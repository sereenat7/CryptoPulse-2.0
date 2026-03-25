"""
DNS security checks — DNSSEC, CAA, record enumeration.
Uses professional "observed/not observed" language.
"""

import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger("cryptopulse.dns")

try:
    import dns.resolver
    import dns.dnssec
    import dns.name
    import dns.rdatatype
    DNS_AVAILABLE = True
except ImportError:
    DNS_AVAILABLE = False
    logger.warning("[DNS] dnspython not installed — DNS checks will be limited")


def check_dns_security(domain: str) -> Dict[str, Any]:
    """
    Comprehensive DNS security check.
    Returns DNSSEC status, CAA records, and record enumeration.
    """
    result = {
        "domain": domain,
        "dnssec_enabled": False,
        "caa_records": [],
        "caa_issue_restricted": False,
        "records": [],
        "issues": [],
        "error": None,
    }

    if not DNS_AVAILABLE:
        result["error"] = "dnspython not installed"
        result["issues"].append({
            "severity": "INFO",
            "issue": "DNS security checks unavailable — dnspython dependency not installed"
        })
        return result

    # DNSSEC check
    _check_dnssec(domain, result)

    # CAA check
    _check_caa(domain, result)

    # Record enumeration
    _enumerate_records(domain, result)

    return result


def _check_dnssec(domain: str, result: Dict):
    """Check DNSSEC validation."""
    try:
        resolver = dns.resolver.Resolver()
        resolver.use_edns(0, dns.flags.DO, 4096)

        try:
            answer = resolver.resolve(domain, "A")
            if answer.response.flags & dns.flags.AD:
                result["dnssec_enabled"] = True
            else:
                result["dnssec_enabled"] = False
        except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN):
            result["dnssec_enabled"] = False
        except Exception:
            result["dnssec_enabled"] = False

        if not result["dnssec_enabled"]:
            result["issues"].append({
                "severity": "MEDIUM",
                "issue": "DNSSEC not observed in this scan — DNS responses may be unauthenticated"
            })
    except Exception as e:
        logger.debug(f"[DNS] DNSSEC check failed for {domain}: {e}")


def _check_caa(domain: str, result: Dict):
    """Check CAA records for CA issuance restrictions."""
    try:
        resolver = dns.resolver.Resolver()
        answers = resolver.resolve(domain, "CAA")
        for rdata in answers:
            caa_str = rdata.to_text()
            result["caa_records"].append(caa_str)
            if "issue" in caa_str.lower() or "issuewild" in caa_str.lower():
                result["caa_issue_restricted"] = True
    except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN):
        result["issues"].append({
            "severity": "LOW",
            "issue": "No CAA records observed — unable to verify CA issuance restrictions"
        })
    except Exception as e:
        logger.debug(f"[DNS] CAA check failed for {domain}: {e}")


def _enumerate_records(domain: str, result: Dict):
    """Enumerate common DNS record types."""
    resolver = dns.resolver.Resolver()
    record_types = ["A", "AAAA", "MX", "NS", "TXT", "CNAME"]

    for rtype in record_types:
        try:
            answers = resolver.resolve(domain, rtype)
            for rdata in answers:
                result["records"].append({
                    "name": domain,
                    "type": rtype,
                    "value": rdata.to_text(),
                    "ttl": answers.rrset.ttl if answers.rrset else None,
                })
        except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN, dns.resolver.NoNameservers):
            pass
        except Exception as e:
            logger.debug(f"[DNS] {rtype} lookup failed for {domain}: {e}")
