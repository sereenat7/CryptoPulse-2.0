# scanner/discovery.py
# Layer 1: Certificate Transparency + DNS subdomain discovery
# Real data from crt.sh public API — no simulation

import asyncio
import aiohttp
import dns.resolver
import dns.name
import socket
import ipaddress
import re
import json
import logging
from typing import Set, List, Dict, Optional, Tuple
from datetime import datetime

logger = logging.getLogger("cryptopulse.discovery")


# ============================================================================
# CDN EDGE NODE PATTERNS — These resolve but can't be TLS-scanned directly
# Pattern-based detection: no hardcoded bank-specific data
# ============================================================================

CDN_EDGE_PATTERNS = [
    # Akamai
    r'\.akamaiedge\.net$', r'\.akamai\.net$', r'\.akadns\.net$',
    r'\.akamaized\.net$', r'\.edgekey\.net$', r'\.edgesuite\.net$',
    # Cloudflare
    r'\.cloudflare\.net$', r'\.cloudflare-dns\.com$',
    # CloudFront / AWS
    r'\.cloudfront\.net$', r'\.amazonaws\.com$', r'\.awsdns-',
    # Fastly
    r'\.fastly\.net$', r'\.fastlylb\.net$',
    # Incapsula / Imperva
    r'\.incapdns\.net$', r'\.impervadns\.net$',
    # Google
    r'\.googleusercontent\.com$', r'\.googlevideo\.com$',
    # Azure
    r'\.azureedge\.net$', r'\.trafficmanager\.net$', r'\.azure-dns\.',
    # Generic CDN patterns
    r'\.cdn\d*\.', r'\.edgecast\.', r'\.stackpathdns\.com$',
    r'\.hwcdn\.net$', r'\.lldns\.net$',
]

CDN_EDGE_RE = [re.compile(p, re.IGNORECASE) for p in CDN_EDGE_PATTERNS]


# ============================================================================
# INTERNAL / NON-SCANNABLE SUBDOMAIN PATTERNS
# UAT, dev, test, staging — firewalled but appear in CT logs
# ============================================================================

INTERNAL_SUBDOMAIN_INDICATORS = [
    'uat.', 'uat-', '-uat.', '.uat.',
    'staging.', 'staging-', '-staging.',
    'dev.', 'dev-', '-dev.',
    'test.', 'test-', '-test.',
    'sandbox.', 'sandbox-',
    'internal.', 'intra.', 'intranet.',
    'preprod.', 'pre-prod.',
    'dr.', 'dr-',          # disaster recovery
    'beta.', 'alpha.',
    'qa.', 'qa-', '-qa.',
    'demo.', 'demo-',
    'local.', 'localhost',
    'corp.', 'vpn.',        # corporate/VPN-only
    'jenkins.', 'ci.', 'cd.',  # CI/CD infrastructure
    'grafana.', 'kibana.', 'prometheus.',  # monitoring
    'jira.', 'confluence.',  # internal tools
]


def is_cdn_edge_domain(hostname: str) -> bool:
    """Check if a hostname is a CDN edge node that can't be scanned directly."""
    hostname_lower = hostname.lower().rstrip('.')
    return any(pattern.search(hostname_lower) for pattern in CDN_EDGE_RE)


def extract_cdn_vendor(hostname: str) -> Optional[str]:
    """Extract the CDN vendor name from a CDN edge hostname for vendor attribution."""
    hostname_lower = hostname.lower()
    vendor_map = {
        'akamai': ['akamai', 'edgekey', 'edgesuite', 'akadns'],
        'cloudflare': ['cloudflare'],
        'aws_cloudfront': ['cloudfront', 'amazonaws'],
        'fastly': ['fastly'],
        'imperva': ['incap', 'imperva'],
        'azure_cdn': ['azureedge', 'trafficmanager'],
        'google_cdn': ['googleusercontent', 'googlevideo'],
        'edgecast': ['edgecast'],
        'stackpath': ['stackpath'],
    }
    for vendor, keywords in vendor_map.items():
        if any(kw in hostname_lower for kw in keywords):
            return vendor
    return None


def classify_subdomain(hostname: str, bank_domain: str) -> str:
    """
    Classify a subdomain for scan pipeline routing.
    Returns: 'scannable', 'internal_skip', 'cdn_skip', 'wildcard_skip'
    """
    hostname_lower = hostname.lower()

    # Skip wildcard-like patterns from CT logs
    if '*' in hostname or hostname.count('.') > 5:
        return 'wildcard_skip'

    # Check internal/non-production indicators against the full hostname
    # e.g. "uat.sbi.co.in" should match "uat." indicator
    # Also check the subdomain prefix (everything before the bank domain)
    prefix = hostname_lower.replace(bank_domain.lower(), '').strip('.')
    # Check full hostname and prefix + dot form for pattern matching
    check_strings = [hostname_lower, f"{prefix}.", f".{prefix}."]
    for check_str in check_strings:
        if any(indicator in check_str for indicator in INTERNAL_SUBDOMAIN_INDICATORS):
            return 'internal_skip'

    # Check CDN edge domains (from CNAME targets, not bank subdomains)
    if is_cdn_edge_domain(hostname):
        return 'cdn_skip'

    return 'scannable'

# ============================================================================
# SSRF PROTECTION — Block private/internal IP ranges
# ============================================================================

BLOCKED_RANGES = [
    ipaddress.ip_network('10.0.0.0/8'),
    ipaddress.ip_network('172.16.0.0/12'),
    ipaddress.ip_network('192.168.0.0/16'),
    ipaddress.ip_network('169.254.0.0/16'),   # AWS metadata
    ipaddress.ip_network('127.0.0.0/8'),      # Loopback
    ipaddress.ip_network('0.0.0.0/8'),
]

DOMAIN_REGEX = re.compile(
    r'^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$'
)


def validate_domain(domain: str) -> str:
    """Validate and sanitize domain input. Raises ValueError if invalid."""
    domain = domain.strip().lower()
    # Remove protocol if present
    domain = re.sub(r'^https?://', '', domain)
    # Remove trailing slash/path
    domain = domain.split('/')[0]
    # Remove port
    domain = domain.split(':')[0]

    if not DOMAIN_REGEX.match(domain):
        raise ValueError(f"Invalid domain format: {domain}")

    # Check if domain resolves to a private IP (SSRF protection)
    try:
        resolved = socket.gethostbyname(domain)
        ip = ipaddress.ip_address(resolved)
        for blocked in BLOCKED_RANGES:
            if ip in blocked:
                raise ValueError(f"Domain resolves to private/internal address")
    except socket.gaierror:
        pass  # Domain might not resolve from here but could be valid

    return domain


# ============================================================================
# DNS FALLBACK RESOLVER — System DNS → Google/Cloudflare fallback
# Fixes: system DNS can't resolve some hosts (e.g. canarabank.com)
# but public resolvers (8.8.8.8, 1.1.1.1) can.
# ============================================================================

def resolve_with_fallback(hostname: str) -> Optional[str]:
    """
    Resolve a hostname to an IP address with fallback DNS.
    1. First tries system DNS via socket.gethostbyname()
    2. If that fails, tries Google/Cloudflare DNS (8.8.8.8, 1.1.1.1)
    Returns the IP address string, or None if both fail.
    """
    # Attempt 1: System DNS
    try:
        ip = socket.gethostbyname(hostname)
        logger.debug(f"[DNS] {hostname} resolved via system DNS: {ip}")
        return ip
    except socket.gaierror:
        logger.debug(f"[DNS] System DNS failed for {hostname}, trying fallback resolvers")

    # Attempt 2: Public DNS fallback (Google + Cloudflare)
    try:
        resolver = dns.resolver.Resolver()
        resolver.timeout = 5
        resolver.lifetime = 5
        resolver.nameservers = ['8.8.8.8', '1.1.1.1']
        answers = resolver.resolve(hostname, 'A')
        for rdata in answers:
            ip = str(rdata)
            logger.info(f"[DNS] {hostname} resolved via fallback DNS: {ip}")
            return ip
    except Exception as e:
        logger.warning(f"[DNS] Fallback DNS also failed for {hostname}: {e}")

    return None


# ============================================================================
# LAYER 1: Certificate Transparency Log Search (crt.sh)
# Every SSL certificate ever issued is publicly logged.
# ============================================================================

async def ct_log_search(domain: str, timeout: int = 30) -> Set[str]:
    """
    Query crt.sh Certificate Transparency logs.
    Returns all subdomains that have ever had a certificate issued.
    This is passive, legal, and exhaustive.
    """
    subdomains = set()
    url = f"https://crt.sh/?q=%.{domain}&output=json"

    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, timeout=aiohttp.ClientTimeout(total=timeout)) as resp:
                if resp.status == 200:
                    certs = await resp.json(content_type=None)
                    for cert in certs:
                        names = (cert.get('name_value') or '').split('\n')
                        for name in names:
                            name = name.strip().lstrip('*.')
                            if name and domain in name and DOMAIN_REGEX.match(name):
                                subdomains.add(name)
                    logger.info(f"[CT] crt.sh returned {len(subdomains)} subdomains for {domain}")
                else:
                    logger.warning(f"[CT] crt.sh returned status {resp.status}")
    except asyncio.TimeoutError:
        logger.warning(f"[CT] crt.sh timed out for {domain}")
    except Exception as e:
        logger.error(f"[CT] crt.sh error: {e}")

    return subdomains


# ============================================================================
# LAYER 2: DNS Resolution — Filter to live hosts
# ============================================================================

async def resolve_subdomains(subdomains: Set[str], bank_domain: str = "") -> List[Dict]:
    """
    Resolve all discovered subdomains to find live hosts.
    Two-pass: classify first (skip internal/CDN), then DNS resolve only scannable hosts.
    Returns list of {hostname, ip, is_live, classification} dicts.
    """
    live_hosts = []
    skipped = {"internal_skip": 0, "cdn_skip": 0, "wildcard_skip": 0}
    scannable = []

    # Pass 1: Classify subdomains before DNS resolution
    for hostname in subdomains:
        classification = classify_subdomain(hostname, bank_domain)
        if classification == 'scannable':
            scannable.append(hostname)
        else:
            skipped[classification] = skipped.get(classification, 0) + 1

    skip_total = sum(skipped.values())
    if skip_total > 0:
        logger.info(f"[DNS] Pre-filter: {len(scannable)} scannable, "
                     f"{skipped.get('internal_skip', 0)} internal, "
                     f"{skipped.get('cdn_skip', 0)} CDN, "
                     f"{skipped.get('wildcard_skip', 0)} wildcard skipped")

    # Pass 2: DNS resolve only scannable subdomains
    resolver = dns.resolver.Resolver()
    resolver.timeout = 5
    resolver.lifetime = 5
    resolver.nameservers = ['8.8.8.8', '1.1.1.1']

    async def resolve_one(hostname: str):
        try:
            loop = asyncio.get_event_loop()
            answers = await loop.run_in_executor(
                None, lambda: resolver.resolve(hostname, 'A')
            )
            for rdata in answers:
                ip = str(rdata)
                ip_obj = ipaddress.ip_address(ip)
                blocked = any(ip_obj in net for net in BLOCKED_RANGES)
                if not blocked:
                    return {"hostname": hostname, "ip": ip, "is_live": True,
                            "classification": "scannable"}
        except Exception:
            pass
        return None

    batch_size = 20
    subdomain_list = list(scannable)
    for i in range(0, len(subdomain_list), batch_size):
        batch = subdomain_list[i:i + batch_size]
        tasks = [resolve_one(h) for h in batch]
        results = await asyncio.gather(*tasks)
        for r in results:
            if r:
                live_hosts.append(r)
        await asyncio.sleep(0.2)

    logger.info(f"[DNS] Resolved {len(live_hosts)} live hosts from {len(scannable)} scannable subdomains "
                f"(filtered {skip_total} non-scannable)")
    return live_hosts


# ============================================================================
# LAYER 3: CNAME Chain Resolution — Discover third-party vendors
# This is the key ecosystem discovery step.
# ============================================================================

async def resolve_cname_chain(hostname: str) -> List[str]:
    """
    Follow the full CNAME chain for a hostname.
    e.g. payments.hdfc.com → CNAME → hdfc.razorpay.com → razorpay.com
    Each non-origin domain in the chain = a third-party vendor.
    """
    chain = []
    resolver = dns.resolver.Resolver()
    resolver.timeout = 5
    resolver.lifetime = 5
    resolver.nameservers = ['8.8.8.8', '1.1.1.1']

    current = hostname
    seen = set()

    try:
        loop = asyncio.get_event_loop()
        for _ in range(10):  # Max 10 hops
            if current in seen:
                break
            seen.add(current)
            try:
                answers = await loop.run_in_executor(
                    None, lambda c=current: resolver.resolve(c, 'CNAME')
                )
                for rdata in answers:
                    target = str(rdata.target).rstrip('.')
                    chain.append(target)
                    current = target
            except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN, dns.resolver.NoNameservers):
                break
            except Exception:
                break
    except Exception:
        pass

    return chain


def extract_root_domain(hostname: str) -> str:
    """Extract root domain from a hostname (e.g., api.razorpay.com → razorpay.com)"""
    parts = hostname.rstrip('.').split('.')
    if len(parts) >= 2:
        # Handle .co.in, .com.au etc.
        if parts[-2] in ('co', 'com', 'org', 'net', 'ac', 'gov') and len(parts) >= 3:
            return '.'.join(parts[-3:])
        return '.'.join(parts[-2:])
    return hostname


async def discover_ecosystem(domain: str, live_hosts: List[Dict]) -> Dict[str, Dict]:
    """
    Map the bank's third-party cryptographic dependencies
    by following CNAME chains for all live hosts.

    CDN edge nodes (akamaiedge.net, cloudfront.net, etc.) are identified
    as vendors but NOT queued for TLS scanning — their main domain is used instead.

    Returns: {vendor_domain: {role, hostnames, cname_evidence, is_cdn_edge, scannable_domain}}
    """
    root = extract_root_domain(domain)
    vendors = {}

    for host_info in live_hosts:
        hostname = host_info['hostname']
        cname_chain = await resolve_cname_chain(hostname)

        for cname_target in cname_chain:
            vendor_root = extract_root_domain(cname_target)
            if vendor_root != root and vendor_root not in ('', domain):
                # Detect CDN edge nodes
                cdn_edge = is_cdn_edge_domain(cname_target)
                cdn_vendor = extract_cdn_vendor(cname_target) if cdn_edge else None

                # For CDN edges, use vendor's main domain for scanning
                # e.g., akamaiedge.net → scan akamai.com instead
                if cdn_edge and cdn_vendor:
                    scannable = _cdn_vendor_main_domain(cdn_vendor)
                else:
                    scannable = vendor_root

                if vendor_root not in vendors:
                    vendors[vendor_root] = {
                        "domain": vendor_root,
                        "hostnames": [],
                        "cname_evidence": [],
                        "role": classify_vendor_role(vendor_root, hostname),
                        "discovered_via": "cname_chain",
                        "confidence": "HIGH",
                        "is_cdn_edge": cdn_edge,
                        "cdn_vendor": cdn_vendor,
                        "scannable_domain": scannable,
                    }
                vendors[vendor_root]["hostnames"].append(hostname)
                vendors[vendor_root]["cname_evidence"].append(
                    f"{hostname} → CNAME → {cname_target}"
                )

    logger.info(f"[ECOSYSTEM] Discovered {len(vendors)} third-party vendors for {domain} "
                f"({sum(1 for v in vendors.values() if v.get('is_cdn_edge'))} CDN edge nodes)")
    return vendors


def _cdn_vendor_main_domain(cdn_vendor: str) -> str:
    """Map CDN vendor key to their main scannable domain."""
    mapping = {
        'akamai': 'akamai.com',
        'cloudflare': 'cloudflare.com',
        'aws_cloudfront': 'amazon.com',
        'fastly': 'fastly.com',
        'imperva': 'imperva.com',
        'azure_cdn': 'microsoft.com',
        'google_cdn': 'google.com',
        'edgecast': 'edgecast.com',
        'stackpath': 'stackpath.com',
    }
    return mapping.get(cdn_vendor, cdn_vendor)


def classify_vendor_role(vendor_domain: str, source_hostname: str) -> str:
    """Classify a vendor's role based on domain name and context."""
    domain_lower = vendor_domain.lower()
    host_lower = source_hostname.lower()

    role_keywords = {
        "Authentication": ["otp", "auth", "login", "sms", "msg91", "twilio", "kaleyra"],
        "Payment Processing": ["pay", "razorpay", "paytm", "billdesk", "cashfree", "juspay", "npci"],
        "Identity Verification": ["kyc", "verify", "idfy", "digilocker", "aadhaar", "bureau"],
        "CDN/Infrastructure": ["cdn", "akamai", "cloudflare", "cloudfront", "fastly", "amazonaws",
                               "edgecast", "stackpath", "limelight"],
        "App Delivery/ZTNA": ["ves.io", "volterra", "f5", "zpath", "zpa-app", "zscaler",
                              "paloalto", "prisma"],
        "Analytics": ["analytics", "google", "mixpanel", "segment", "amplitude"],
        "Fraud Detection": ["fraud", "risk", "bureau", "perfios", "experian"],
        "Communication": ["mail", "sendgrid", "mailgun", "ses", "smtp"],
        "Cloud/SaaS": ["azure", "microsoft", "salesforce", "oracle", "sap"],
    }

    combined = f"{domain_lower} {host_lower}"
    for role, keywords in role_keywords.items():
        if any(kw in combined for kw in keywords):
            return role

    return "Third-party Service"
