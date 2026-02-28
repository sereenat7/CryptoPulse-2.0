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
from typing import Set, List, Dict, Optional
from datetime import datetime

logger = logging.getLogger("cryptopulse.discovery")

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

async def resolve_subdomains(subdomains: Set[str]) -> List[Dict]:
    """
    Resolve all discovered subdomains to find live hosts.
    Returns list of {hostname, ip, is_live} dicts.
    """
    live_hosts = []
    resolver = dns.resolver.Resolver()
    resolver.timeout = 5
    resolver.lifetime = 5
    # Use Google + Cloudflare DNS for reliability
    resolver.nameservers = ['8.8.8.8', '1.1.1.1']

    async def resolve_one(hostname: str):
        try:
            loop = asyncio.get_event_loop()
            answers = await loop.run_in_executor(
                None, lambda: resolver.resolve(hostname, 'A')
            )
            for rdata in answers:
                ip = str(rdata)
                # SSRF check
                ip_obj = ipaddress.ip_address(ip)
                blocked = any(ip_obj in net for net in BLOCKED_RANGES)
                if not blocked:
                    return {"hostname": hostname, "ip": ip, "is_live": True}
        except Exception:
            pass
        return None

    # Resolve in batches to avoid overwhelming DNS
    batch_size = 20
    subdomain_list = list(subdomains)
    for i in range(0, len(subdomain_list), batch_size):
        batch = subdomain_list[i:i + batch_size]
        tasks = [resolve_one(h) for h in batch]
        results = await asyncio.gather(*tasks)
        for r in results:
            if r:
                live_hosts.append(r)
        await asyncio.sleep(0.2)  # Rate limiting

    logger.info(f"[DNS] Resolved {len(live_hosts)} live hosts from {len(subdomains)} subdomains")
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
    
    Returns: {vendor_domain: {role, hostnames, cname_evidence}}
    """
    root = extract_root_domain(domain)
    vendors = {}

    for host_info in live_hosts:
        hostname = host_info['hostname']
        cname_chain = await resolve_cname_chain(hostname)

        for cname_target in cname_chain:
            vendor_root = extract_root_domain(cname_target)
            # If it's not the same organization, it's a vendor
            if vendor_root != root and vendor_root not in ('', domain):
                if vendor_root not in vendors:
                    vendors[vendor_root] = {
                        "domain": vendor_root,
                        "hostnames": [],
                        "cname_evidence": [],
                        "role": classify_vendor_role(vendor_root, hostname),
                        "discovered_via": "cname_chain",
                        "confidence": "HIGH"
                    }
                vendors[vendor_root]["hostnames"].append(hostname)
                vendors[vendor_root]["cname_evidence"].append(
                    f"{hostname} → CNAME → {cname_target}"
                )

    logger.info(f"[ECOSYSTEM] Discovered {len(vendors)} third-party vendors for {domain}")
    return vendors


def classify_vendor_role(vendor_domain: str, source_hostname: str) -> str:
    """Classify a vendor's role based on domain name and context."""
    domain_lower = vendor_domain.lower()
    host_lower = source_hostname.lower()

    role_keywords = {
        "Authentication": ["otp", "auth", "login", "sms", "msg91", "twilio", "kaleyra"],
        "Payment Processing": ["pay", "razorpay", "paytm", "billdesk", "cashfree", "juspay", "npci"],
        "Identity Verification": ["kyc", "verify", "idfy", "digilocker", "aadhaar", "bureau"],
        "CDN/Infrastructure": ["cdn", "akamai", "cloudflare", "cloudfront", "fastly", "amazonaws"],
        "Analytics": ["analytics", "google", "mixpanel", "segment", "amplitude"],
        "Fraud Detection": ["fraud", "risk", "bureau", "perfios", "experian"],
        "Communication": ["mail", "sendgrid", "mailgun", "ses", "smtp"],
    }

    combined = f"{domain_lower} {host_lower}"
    for role, keywords in role_keywords.items():
        if any(kw in combined for kw in keywords):
            return role

    return "Third-party Service"
