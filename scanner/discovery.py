# scanner/discovery.py
# Layer 1: Certificate Transparency + DNS subdomain discovery
# Offline mode: uses local inventory instead of crt.sh
# For PNB bank's air-gapped deployment

import asyncio
import os
import aiohttp
import dns.resolver
import dns.name
import socket
import ipaddress
import re
import json
import logging
from typing import Set, List, Dict, Optional, Tuple, Any
from datetime import datetime
from urllib.parse import urlparse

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

# Minimal skip list for aggressive mode — only truly unscannable hosts
AGGRESSIVE_SKIP_INDICATORS = [
    'localhost', 'local.',
    'jenkins.', 'ci.', 'cd.',
    'grafana.', 'kibana.', 'prometheus.',
    'jira.', 'confluence.',
]

# ============================================================================
# BANKING-SPECIFIC DNS BRUTE-FORCE WORDLIST
# Covers: core banking, payments, mobile, admin, infra, compliance, VPN
# ============================================================================

BANKING_SUBDOMAIN_WORDLIST = [
    # Core banking services
    "netbanking", "ibanking", "ebanking", "mbanking", "onlinebanking",
    "corporatebanking", "corporate", "corp", "treasury", "trade", "forex", "fx",
    "retail", "wholesale", "wealth", "loans", "mortgage", "cards",
    "creditcard", "debitcard", "prepaid",
    # Payment systems (India-specific)
    "upi", "imps", "neft", "rtgs", "bbps", "nach", "ecs", "npci",
    "swift", "sfms", "payments", "pay", "checkout", "pg", "paymentgateway",
    # Mobile / App
    "mobile", "mobileapp", "app", "android", "ios", "m", "mapi",
    # API / Services
    "api", "api2", "api3", "rest", "gateway", "gw", "service", "services",
    "microservice", "ms", "backend", "v1", "v2", "v3",
    "oauth", "sso", "auth", "login", "signin", "register", "identity", "iam",
    "developer", "developers", "open", "openapi", "sandbox",
    # Admin / Internal
    "admin", "crm", "erp", "hrms", "portal", "staff", "employee",
    "intranet", "extranet", "internal",
    # KYC / Compliance
    "kyc", "aml", "compliance", "audit", "report", "ckyc",
    # Infrastructure
    "mail", "mx", "smtp", "owa", "exchange", "webmail", "email",
    "dns1", "dns2", "ns1", "ns2", "ns3", "ftp", "sftp", "backup",
    "cdn", "static", "assets", "media", "images", "img", "files", "download",
    "waf", "firewall", "proxy", "lb", "edge", "cache",
    # Monitoring / Analytics
    "dashboard", "analytics", "monitor", "alerts", "status", "health",
    # VPN / Remote access
    "vpn", "remote", "sslvpn", "ra", "access", "connect", "tunnel",
    "gw", "gateway2", "ztna", "citrix", "netscaler", "pulse",
    # Partners / B2B
    "b2b", "partner", "vendor", "merchant", "agent", "dsa", "bc",
    # Banking abbreviations
    "ib", "cb", "rb", "tb", "pb", "nb", "ob", "db",
    "internet", "online", "digital", "direct", "express", "lite", "plus",
    # Core banking systems
    "cbs", "core", "finacle", "flexcube", "bancs", "temenos",
    # Content / Support
    "cms", "blog", "docs", "support", "help", "ticket", "chat",
    "www", "www2", "web", "web2", "site",
    # Test / Staging (wanted in aggressive mode)
    "uat", "staging", "preprod", "demo", "beta", "alpha", "dev", "test",
    "qa", "sandbox",
]

# Alternate TLS ports to probe in aggressive mode
ALTERNATE_TLS_PORTS = [443, 8443, 4443, 8080, 9443, 10443, 444]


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


def classify_subdomain(hostname: str, bank_domain: str, aggressive: bool = False) -> str:
    """
    Classify a subdomain for scan pipeline routing.
    Returns: 'scannable', 'internal_skip', 'cdn_skip', 'wildcard_skip'

    In aggressive mode, only skip truly unscannable hosts (localhost, CI/CD, monitoring tools).
    VPN, corporate, remote, staging etc. are kept as scannable.
    """
    hostname_lower = hostname.lower()

    # Skip wildcard-like patterns from CT logs
    if '*' in hostname or hostname.count('.') > 5:
        return 'wildcard_skip'

    # Choose indicator list based on mode
    indicators = AGGRESSIVE_SKIP_INDICATORS if aggressive else INTERNAL_SUBDOMAIN_INDICATORS

    # Check internal/non-production indicators against the full hostname
    prefix = hostname_lower.replace(bank_domain.lower(), '').strip('.')
    check_strings = [hostname_lower, f"{prefix}.", f".{prefix}."]
    for check_str in check_strings:
        if any(indicator in check_str for indicator in indicators):
            return 'internal_skip'

    # Check CDN edge domains (from CNAME targets, not bank subdomains)
    if is_cdn_edge_domain(hostname):
        return 'cdn_skip'

    return 'scannable'

# ============================================================================
# SSRF PROTECTION — Block private/internal IP ranges
# ============================================================================

# ALLOW_PRIVATE_IPS=true enables scanning internal/private IP ranges
# Required for PNB bank's internal deployment where targets ARE on private IPs
ALLOW_PRIVATE_IPS = os.getenv("ALLOW_PRIVATE_IPS", "false").lower() in ("true", "1", "yes")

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
    # When ALLOW_PRIVATE_IPS=true (bank internal deployment), skip this check
    if not ALLOW_PRIVATE_IPS:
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
    Offline replacement for crt.sh Certificate Transparency log search.

    Uses local subdomain inventory (config/internal_subdomains.json)
    and certificate inventory (config/cert_inventory.json) instead of
    external CT log APIs.

    For PNB bank's air-gapped deployment — no external API calls.
    The bank's IT team maintains these inventory files from DNS zone
    exports and PKI certificate management system.
    """
    subdomains = set()

    try:
        from scanner.local_asset_inventory import (
            get_subdomains_for_domain,
            get_certs_for_domain,
            get_assets_for_domain,
        )

        # Source 1: Internal subdomain inventory (DNS zone exports)
        local_subs = get_subdomains_for_domain(domain)
        subdomains.update(local_subs)

        # Source 2: Certificate inventory SANs (PKI system)
        certs = get_certs_for_domain(domain)
        for cert in certs:
            for san in cert.get("san", []):
                san_clean = san.strip().lstrip("*.")
                if san_clean and domain in san_clean:
                    subdomains.add(san_clean)

        # Source 3: Asset inventory hostnames (CMDB/IPAM)
        assets = get_assets_for_domain(domain)
        for asset in assets:
            hostname = asset.get("hostname", "").strip()
            if hostname and domain in hostname:
                subdomains.add(hostname)

        logger.info(f"[CT-Offline] Local inventory returned {len(subdomains)} subdomains for {domain}")

    except ImportError:
        logger.warning("[CT-Offline] Local inventory module not available")
    except Exception as e:
        logger.error(f"[CT-Offline] Local inventory error: {e}")

    return subdomains


# ============================================================================
# LAYER 2: DNS Resolution — Filter to live hosts
# ============================================================================

async def resolve_subdomains(subdomains: Set[str], bank_domain: str = "",
                             aggressive: bool = False) -> List[Dict]:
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
        classification = classify_subdomain(hostname, bank_domain, aggressive=aggressive)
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


# ============================================================================
# AGGRESSIVE DISCOVERY — Brute-force, Passive DNS, SPF/DMARC/MX Mining
# ============================================================================

async def dns_brute_force(domain: str, wordlist: List[str] = None) -> Set[str]:
    """
    Brute-force subdomains by resolving {word}.{domain} for each word in the wordlist.
    Batches of 30, concurrency semaphore of 10, 0.1s inter-batch sleep.
    Returns set of resolved subdomains.
    """
    if wordlist is None:
        wordlist = BANKING_SUBDOMAIN_WORDLIST

    discovered = set()
    resolver = dns.resolver.Resolver()
    resolver.timeout = 3
    resolver.lifetime = 3
    resolver.nameservers = ['8.8.8.8', '1.1.1.1']
    semaphore = asyncio.Semaphore(10)

    async def try_resolve(word: str):
        target = f"{word}.{domain}"
        async with semaphore:
            try:
                loop = asyncio.get_event_loop()
                answers = await loop.run_in_executor(
                    None, lambda: resolver.resolve(target, 'A')
                )
                for rdata in answers:
                    ip = str(rdata)
                    ip_obj = ipaddress.ip_address(ip)
                    if not any(ip_obj in net for net in BLOCKED_RANGES):
                        discovered.add(target)
                        break
            except Exception:
                pass

    batch_size = 30
    for i in range(0, len(wordlist), batch_size):
        batch = wordlist[i:i + batch_size]
        await asyncio.gather(*[try_resolve(w) for w in batch])
        await asyncio.sleep(0.1)

    logger.info(f"[BRUTE] DNS brute-force found {len(discovered)} live subdomains for {domain}")
    return discovered


async def passive_dns_sources(domain: str) -> Set[str]:
    """
    Query passive DNS sources for subdomain enumeration.
    Sources: Common Crawl CDX, Wayback Machine CDX, SecurityTrails (if key set).

    OFFLINE MODE (default for air-gapped bank deployment):
    When ALLOW_EXTERNAL_PASSIVE_DNS is not set to "true", this function
    returns an empty set immediately without any external network calls.
    All discovery is handled by local inventory + DNS brute-force instead.
    """
    # ── Offline guard ────────────────────────────────────────────────────────
    if os.getenv("ALLOW_EXTERNAL_PASSIVE_DNS", "false").lower() not in ("true", "1", "yes"):
        logger.debug(f"[PASSIVE] Skipping external passive DNS (offline mode) for {domain}")
        return set()
    # ─────────────────────────────────────────────────────────────────────────

    results: Set[str] = set()

    async def _wayback_cdx():
        subs = set()
        url = (
            f"https://web.archive.org/cdx/search/cdx"
            f"?url=*.{domain}/*&output=json&fl=original&collapse=urlkey&limit=500"
        )
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, timeout=aiohttp.ClientTimeout(total=15)) as resp:
                    if resp.status == 200:
                        data = await resp.json(content_type=None)
                        for row in data:
                            if isinstance(row, list) and row:
                                raw_url = row[0] if len(row) == 1 else row[0]
                            elif isinstance(row, str):
                                raw_url = row
                            else:
                                continue
                            try:
                                parsed = urlparse(raw_url if '://' in raw_url else f"https://{raw_url}")
                                host = parsed.hostname or ""
                                if host and domain in host and DOMAIN_REGEX.match(host):
                                    subs.add(host.lower())
                            except Exception:
                                pass
        except Exception as e:
            logger.debug(f"[PASSIVE] Wayback CDX failed: {e}")
        return subs

    async def _commoncrawl_cdx():
        subs = set()
        url = (
            f"https://index.commoncrawl.org/CC-MAIN-2025-08-index"
            f"?url=*.{domain}&output=json&limit=200"
        )
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, timeout=aiohttp.ClientTimeout(total=15)) as resp:
                    if resp.status == 200:
                        text = await resp.text()
                        for line in text.strip().split('\n'):
                            try:
                                entry = json.loads(line)
                                raw_url = entry.get("url", "")
                                parsed = urlparse(raw_url if '://' in raw_url else f"https://{raw_url}")
                                host = parsed.hostname or ""
                                if host and domain in host and DOMAIN_REGEX.match(host):
                                    subs.add(host.lower())
                            except Exception:
                                pass
        except Exception as e:
            logger.debug(f"[PASSIVE] Common Crawl failed: {e}")
        return subs

    async def _securitytrails():
        subs = set()
        api_key = os.getenv("SECURITYTRAILS_API_KEY", "")
        if not api_key:
            return subs
        url = f"https://api.securitytrails.com/v1/domain/{domain}/subdomains"
        headers = {"APIKEY": api_key, "Accept": "application/json"}
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, headers=headers,
                                       timeout=aiohttp.ClientTimeout(total=15)) as resp:
                    if resp.status == 200:
                        data = await resp.json(content_type=None)
                        for sub in data.get("subdomains", []):
                            full = f"{sub}.{domain}".lower()
                            if DOMAIN_REGEX.match(full):
                                subs.add(full)
        except Exception as e:
            logger.debug(f"[PASSIVE] SecurityTrails failed: {e}")
        return subs

    # Run all sources in parallel
    wayback, cc, st = await asyncio.gather(
        _wayback_cdx(), _commoncrawl_cdx(), _securitytrails(),
        return_exceptions=True,
    )
    for source in [wayback, cc, st]:
        if isinstance(source, set):
            results.update(source)

    logger.info(f"[PASSIVE] Passive DNS sources found {len(results)} subdomains for {domain}")
    return results


async def dns_record_mining(domain: str) -> Dict[str, Any]:
    """
    Mine DNS records (SPF, DMARC, MX) for hidden vendor infrastructure.
    - SPF: follows include: directives (max 3 levels) to find email/marketing vendors
    - DMARC: extracts rua/ruf reporting URIs
    - MX: discovers email service providers
    Returns dict with discovered vendor domains.
    """
    result: Dict[str, Any] = {
        "spf_includes": [],
        "dmarc_reporters": [],
        "mx_hosts": [],
        "discovered_vendors": [],
    }

    resolver = dns.resolver.Resolver()
    resolver.timeout = 5
    resolver.lifetime = 5
    resolver.nameservers = ['8.8.8.8', '1.1.1.1']

    # SPF parsing — follow include: directives
    def _parse_spf(dom: str, depth: int = 0) -> List[str]:
        if depth > 3:
            return []
        includes = []
        try:
            answers = resolver.resolve(dom, 'TXT')
            for rdata in answers:
                txt = str(rdata).strip('"')
                if 'v=spf1' in txt.lower():
                    parts = txt.split()
                    for part in parts:
                        if part.startswith('include:'):
                            inc_domain = part.split(':', 1)[1]
                            includes.append(inc_domain)
                            includes.extend(_parse_spf(inc_domain, depth + 1))
                        elif part.startswith('a:') or part.startswith('mx:'):
                            inc_domain = part.split(':', 1)[1]
                            includes.append(inc_domain)
        except Exception:
            pass
        return includes

    loop = asyncio.get_event_loop()
    try:
        spf_includes = await loop.run_in_executor(None, _parse_spf, domain, 0)
        result["spf_includes"] = list(set(spf_includes))
        for inc in result["spf_includes"]:
            root = extract_root_domain(inc)
            if root != extract_root_domain(domain):
                result["discovered_vendors"].append({
                    "domain": root,
                    "source": "spf",
                    "evidence": f"SPF include:{inc}",
                    "role": classify_vendor_role(root, f"spf.{domain}"),
                })
    except Exception as e:
        logger.debug(f"[DNS-MINE] SPF parsing failed for {domain}: {e}")

    # DMARC parsing
    try:
        def _parse_dmarc():
            reporters = []
            try:
                answers = resolver.resolve(f"_dmarc.{domain}", 'TXT')
                for rdata in answers:
                    txt = str(rdata).strip('"')
                    for part in txt.split(';'):
                        part = part.strip()
                        if part.startswith('rua=') or part.startswith('ruf='):
                            uris = part.split('=', 1)[1]
                            for uri in uris.split(','):
                                uri = uri.strip()
                                if uri.startswith('mailto:'):
                                    email_domain = uri.split('@')[-1].strip()
                                    reporters.append(email_domain)
            except Exception:
                pass
            return reporters

        dmarc_reporters = await loop.run_in_executor(None, _parse_dmarc)
        result["dmarc_reporters"] = dmarc_reporters
        for rep in dmarc_reporters:
            root = extract_root_domain(rep)
            if root != extract_root_domain(domain):
                result["discovered_vendors"].append({
                    "domain": root,
                    "source": "dmarc",
                    "evidence": f"DMARC rua/ruf: {rep}",
                    "role": classify_vendor_role(root, f"dmarc.{domain}"),
                })
    except Exception as e:
        logger.debug(f"[DNS-MINE] DMARC parsing failed for {domain}: {e}")

    # MX records
    try:
        def _parse_mx():
            mx_hosts = []
            try:
                answers = resolver.resolve(domain, 'MX')
                for rdata in answers:
                    mx_host = str(rdata.exchange).rstrip('.')
                    mx_hosts.append(mx_host)
            except Exception:
                pass
            return mx_hosts

        mx_hosts = await loop.run_in_executor(None, _parse_mx)
        result["mx_hosts"] = mx_hosts
        for mx in mx_hosts:
            root = extract_root_domain(mx)
            if root != extract_root_domain(domain):
                result["discovered_vendors"].append({
                    "domain": root,
                    "source": "mx",
                    "evidence": f"MX record: {mx}",
                    "role": classify_vendor_role(root, f"mx.{domain}"),
                })
    except Exception as e:
        logger.debug(f"[DNS-MINE] MX parsing failed for {domain}: {e}")

    # Deduplicate vendors
    seen = set()
    unique_vendors = []
    for v in result["discovered_vendors"]:
        if v["domain"] not in seen:
            seen.add(v["domain"])
            unique_vendors.append(v)
    result["discovered_vendors"] = unique_vendors

    logger.info(f"[DNS-MINE] Found {len(result['discovered_vendors'])} vendors via "
                f"SPF/DMARC/MX for {domain}")
    return result


async def probe_alternate_ports(hostname: str,
                                 ports: List[int] = None) -> List[int]:
    """
    TCP connect probe on each port to find non-443 TLS services.
    Uses 3s timeout per port. Returns list of open ports.
    """
    if ports is None:
        ports = ALTERNATE_TLS_PORTS

    from scanner.tls_scanner import quick_port_check

    open_ports = []
    loop = asyncio.get_event_loop()

    async def check_port(port: int):
        try:
            is_open = await loop.run_in_executor(
                None, quick_port_check, hostname, port, 3.0
            )
            if is_open:
                open_ports.append(port)
        except Exception:
            pass

    await asyncio.gather(*[check_port(p) for p in ports])
    return sorted(open_ports)
