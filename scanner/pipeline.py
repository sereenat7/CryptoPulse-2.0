# scanner/pipeline.py
# Unified scan pipeline orchestrator
# Layered pipeline — Discovery-first design:
#   Graph Build (crawl) → Classify → Probe → Correlate → Score → Report
#
# The crawler (scanner/crawler.py) is the new discovery layer.
# It seeds from local inventory + internal connectors, then expands
# the asset graph via DNS, TLS SANs, HTTP/JS parsing, and connector
# queries before any active probing begins.
#
# Supports quick/standard/deep/aggressive modes.

import asyncio
import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

from scanner.models import (
    ScanSummary,
    HostScanResult,
    EndpointCluster,
    CoverageLimitations,
    RiskFinding,
    RiskCategory,
    Severity,
)

logger = logging.getLogger("cryptopulse.pipeline")

# ── Mode configs ─────────────────────────────────────────────────────────────

SCAN_MODES = {
    "quick": {
        "max_subdomains": 20,
        "max_hosts": 5,
        "cipher_probe": False,
        "consistency_attempts": 1,
        "redirect_chain": False,
        "deep_cert": False,
    },
    "standard": {
        "max_subdomains": 60,
        "max_hosts": 15,
        "cipher_probe": False,
        "consistency_attempts": 2,
        "redirect_chain": True,
        "deep_cert": True,
    },
    "deep": {
        "max_subdomains": 200,
        "max_hosts": 40,
        "cipher_probe": True,
        "consistency_attempts": 3,
        "redirect_chain": True,
        "deep_cert": True,
    },
    "aggressive": {
        "max_subdomains": 500,
        "max_hosts": 100,
        "cipher_probe": True,
        "consistency_attempts": 3,
        "redirect_chain": True,
        "deep_cert": True,
        "multiport": True,
        "dns_bruteforce": True,
        "osint_enrichment": True,
        "max_api_endpoints": 50,
        "max_http_targets": 25,
        "max_vendor_hosts": 60,
        "max_cname_checks": 80,
    },
}


# ── Helpers ───────────────────────────────────────────────────────────────────

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _elapsed(start: float) -> float:
    return round(time.monotonic() - start, 3)


def _deduplicate_hosts(live_hosts: List[Dict]) -> List[Dict]:
    """
    Deduplicate hosts that share the same resolved IP + cert fingerprint.
    Keeps the first representative; marks others in clusters.
    Returns unique list.
    """
    seen: Dict[str, str] = {}  # "ip:fingerprint" -> representative hostname
    unique = []
    for host in live_hosts:
        ip = host.get("ip") or host.get("hostname")
        fingerprint = (host.get("certificate") or {}).get("fingerprint_sha256", "")
        key = f"{ip}:{fingerprint}" if fingerprint else host.get("hostname", "")
        if key not in seen:
            seen[key] = host.get("hostname", "")
            unique.append(host)
    return unique


def _build_clusters(live_hosts: List[Dict]) -> List[EndpointCluster]:
    """Group hosts that share cert fingerprint + IP into clusters."""
    groups: Dict[str, List[str]] = {}
    ips: Dict[str, str] = {}
    fingerprints: Dict[str, str] = {}

    for host in live_hosts:
        hostname = host.get("hostname", "")
        ip = host.get("ip") or host.get("hostname", "")
        fingerprint = (host.get("certificate") or {}).get("fingerprint_sha256", "")
        key = f"{ip}:{fingerprint}" if fingerprint else hostname
        if key not in groups:
            groups[key] = []
            ips[key] = ip
            fingerprints[key] = fingerprint
        groups[key].append(hostname)

    clusters = []
    for key, hostnames in groups.items():
        if len(hostnames) > 1:
            clusters.append(EndpointCluster(
                cluster_id=str(uuid.uuid4())[:8],
                cert_fingerprint=fingerprints[key],
                ip=ips[key],
                hostnames=hostnames,
                representative_host=hostnames[0],
                note=f"{len(hostnames)} endpoints share cert fingerprint + IP — "
                     "scanning representative only avoids redundant scans",
            ))
    return clusters


def _build_coverage(
    discovered: int,
    scanned: int,
    mode: str,
    max_hosts: int,
) -> CoverageLimitations:
    """Generate honest coverage gap statements."""
    limitations = []
    not_scanned = max(0, discovered - scanned)

    if not_scanned > 0:
        limitations.append(
            f"{not_scanned} discovered subdomains not scanned — "
            f"results are based on scanned endpoints only"
        )
    if mode == "quick":
        limitations.append(
            "Quick mode used — cipher probing, deep cert analysis, "
            "and redirect chain mapping not performed"
        )
    if discovered == 0:
        limitations.append(
            "No subdomains discovered via CT logs — coverage limited to root domain; "
            "actual subdomain count may be higher"
        )
    if scanned < 3:
        limitations.append(
            "Fewer than 3 endpoints scanned — confidence in bank-level scoring is low; "
            "partial coverage only"
        )

    if not_scanned == 0 and discovered >= 3:
        confidence = "high"
    elif scanned >= max(3, discovered // 2):
        confidence = "partial"
    else:
        confidence = "low"

    return CoverageLimitations(
        total_discovered=discovered,
        total_scanned=scanned,
        not_scanned_count=not_scanned,
        limitations=limitations,
        confidence_level=confidence,
    )


# ── Main pipeline ─────────────────────────────────────────────────────────────

class ScanPipeline:
    """
    Discovery-first scan orchestrator.

    Stages:
      1. Graph Build  — crawl asset graph (DNS + TLS SANs + HTTP/JS + connectors)
      2. Classify     — extract scannable hosts, deduplicate, cluster
      3. Probe        — TLS / cert / HTTP / DNS per host
      4. Correlate    — run VendorLinker; attach graph to evidence
      5. Scoring      — current security, quantum, operational scores
      6. Summary      — aggregate findings + coverage statement
    """

    def __init__(self, domain: str, mode: str = "standard"):
        self.domain = domain
        self.mode = mode if mode in SCAN_MODES else "standard"
        self.cfg = SCAN_MODES[self.mode]
        self.scan_id = str(uuid.uuid4())
        self._stage_times: Dict[str, float] = {}
        self._evidence: Dict[str, Any] = {}
        self._asset_graph = None  # populated in stage 1

    async def run(self) -> ScanSummary:
        pipeline_start = time.monotonic()
        logger.info(f"[Pipeline] Starting {self.mode} scan of {self.domain} "
                    f"(id={self.scan_id})")

        summary = ScanSummary(
            domain=self.domain,
            scan_id=self.scan_id,
            scan_date=_now_iso(),
            mode=self.mode,
        )

        # ── Stage 1: Build asset graph (crawler) ─────────────────────────────
        t = time.monotonic()
        live_hosts, subdomains_found = await self._stage_build_graph()
        self._stage_times["graph_build"] = _elapsed(t)
        summary.subdomains_discovered = subdomains_found
        summary.endpoints_discovered = len(live_hosts)
        logger.info(
            f"[Pipeline] Graph build: {subdomains_found} subdomains, "
            f"{len(live_hosts)} live hosts ({self._stage_times['graph_build']:.1f}s)"
        )

        if not live_hosts:
            summary.coverage = _build_coverage(
                subdomains_found, 0, self.mode, self.cfg["max_hosts"]
            )
            summary.coverage.limitations.insert(
                0, "No reachable endpoints found — scan unable to proceed"
            )
            summary.total_duration_seconds = _elapsed(pipeline_start)
            return summary

        # ── Stage 2: Classify / deduplicate ──────────────────────────────────
        t = time.monotonic()
        live_hosts_deduped = _deduplicate_hosts(live_hosts)
        clusters = _build_clusters(live_hosts)
        hosts_to_scan = live_hosts_deduped[: self.cfg["max_hosts"]]
        self._stage_times["classify"] = _elapsed(t)
        logger.info(
            f"[Pipeline] Classify: {len(hosts_to_scan)} hosts to scan "
            f"({len(clusters)} clusters found)"
        )

        # ── Stage 3: Per-host probing ─────────────────────────────────────────
        t = time.monotonic()
        host_results = await self._stage_scan_hosts(hosts_to_scan)
        self._stage_times["scan_hosts"] = _elapsed(t)
        logger.info(
            f"[Pipeline] Host scans complete ({self._stage_times['scan_hosts']:.1f}s)"
        )

        # ── Stage 4: Correlate — vendor linker ───────────────────────────────
        t = time.monotonic()
        vendor_summary = self._stage_correlate()
        self._stage_times["correlate"] = _elapsed(t)

        # ── Stage 5: Scoring ──────────────────────────────────────────────────
        t = time.monotonic()
        (
            current_sec_score,
            quantum_score,
            operational_score,
            all_findings,
        ) = self._stage_scoring(host_results)
        self._stage_times["scoring"] = _elapsed(t)

        # ── Stage 6: Summary ──────────────────────────────────────────────────
        coverage = _build_coverage(
            subdomains_found,
            len(host_results),
            self.mode,
            self.cfg["max_hosts"],
        )

        summary.stage_timings = self._stage_times
        summary.total_duration_seconds = _elapsed(pipeline_start)
        summary.endpoints_scanned = len(host_results)
        summary.hosts = host_results
        summary.clusters = clusters
        summary.current_security_score = current_sec_score
        summary.quantum_readiness_score = quantum_score
        summary.operational_score = operational_score
        summary.overall_qms = round(
            current_sec_score * 0.35
            + quantum_score * 0.45
            + operational_score * 0.20
        )
        summary.all_findings = all_findings
        summary.critical_count = sum(
            1 for f in all_findings if f.severity == Severity.CRITICAL
        )
        summary.high_count = sum(
            1 for f in all_findings if f.severity == Severity.HIGH
        )
        summary.medium_count = sum(
            1 for f in all_findings if f.severity == Severity.MEDIUM
        )
        summary.low_count = sum(
            1 for f in all_findings if f.severity == Severity.LOW
        )
        summary.coverage = coverage
        summary.vendors = vendor_summary.get("vendors", [])
        summary.raw_evidence = self._evidence

        logger.info(
            f"[Pipeline] Complete — QMS={summary.overall_qms}, "
            f"findings={len(all_findings)}, vendors={len(summary.vendors)} "
            f"(total {summary.total_duration_seconds:.1f}s)"
        )
        return summary

    # ── Stage implementations ─────────────────────────────────────────────────

    async def _stage_build_graph(self):
        """
        Run the frontier-based asset crawler to build the discovery graph.
        Returns (live_hosts, subdomains_found) in the same format the rest
        of the pipeline expects, so downstream stages need no changes.
        """
        from scanner.crawler import AssetCrawler
        from scanner.asset_graph import NodeType

        crawler = AssetCrawler(domain=self.domain, mode=self.mode)
        graph = await crawler.crawl()
        self._asset_graph = graph

        # Store graph summary in evidence
        self._evidence["asset_graph"] = graph.summary()
        self._evidence["asset_graph_nodes"] = len(graph.nodes)
        self._evidence["asset_graph_edges"] = len(graph.edges)

        # Build live_hosts list from HOSTNAME / VIP / DOMAIN / VPN_ENDPOINT nodes
        scannable_types = {
            NodeType.HOSTNAME, NodeType.VIP, NodeType.DOMAIN, NodeType.VPN_ENDPOINT
        }
        live_hosts = []
        for node in graph.nodes.values():
            if node.node_type in scannable_types:
                live_hosts.append({
                    "hostname": node.value,
                    "ip": node.metadata.get("ip"),
                    "port": node.metadata.get("port", 443),
                    "node_id": node.id,
                    "node_type": node.node_type.value,
                    "zone": node.zone,
                    "criticality": node.metadata.get("criticality"),
                })

        # Count unique hostnames/subdomains (HOSTNAME + DOMAIN nodes)
        subdomain_nodes = (
            graph.nodes_by_type(NodeType.HOSTNAME)
            + graph.nodes_by_type(NodeType.DOMAIN)
        )
        subdomains_found = len(subdomain_nodes)

        self._evidence["live_hosts_raw"] = [h["hostname"] for h in live_hosts]
        logger.info(
            f"[Pipeline:Graph] {subdomains_found} subdomains, "
            f"{len(live_hosts)} scannable endpoints discovered"
        )
        return live_hosts, subdomains_found

    def _stage_correlate(self) -> Dict[str, Any]:
        """
        Run VendorLinker against the populated asset graph.
        Returns vendor summary dict.
        """
        if self._asset_graph is None:
            return {"total_vendors": 0, "vendors": []}

        from scanner.vendor_linker import VendorLinker
        from scanner.discovery import extract_root_domain

        root = extract_root_domain(self.domain)
        linker = VendorLinker(self._asset_graph, root_domain=root)
        summary = linker.link_vendors()

        self._evidence["vendor_summary"] = summary
        logger.info(
            f"[Pipeline:Correlate] {summary.get('total_vendors', 0)} vendors linked"
        )
        return summary

    async def _stage_scan_hosts(self, hosts: List[Dict]) -> List[HostScanResult]:
        """Run transport, cert, HTTP, DNS, intelligence stages on each host."""
        tasks = [self._scan_one_host(h) for h in hosts]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        host_results = []
        for r in results:
            if isinstance(r, Exception):
                logger.warning(f"[Pipeline] Host scan exception: {r}")
            elif r is not None:
                host_results.append(r)
        return host_results

    async def _scan_one_host(self, host_info: Dict) -> Optional[HostScanResult]:
        """Full scan pipeline for one host."""
        hostname = host_info.get("hostname", "")
        port = host_info.get("port", 443)
        if not hostname:
            return None

        result = HostScanResult(
            hostname=hostname,
            port=port,
            ip=host_info.get("ip"),
            scan_time=_now_iso(),
        )

        # ── Transport: TLS scan ───────────────────────────────────────────────
        try:
            from scanner.tls_scanner import (
                scan_single_host,
                categorize_endpoint,
                check_server_cipher_preference,
                fingerprint_waf_cdn,
            )
            loop = asyncio.get_event_loop()
            raw_tls = await loop.run_in_executor(
                None, scan_single_host, hostname, port
            )
            result.raw_tls = raw_tls
            result.endpoint_type = categorize_endpoint(hostname, raw_tls)

            # Server cipher preference (deep mode only)
            if self.cfg["cipher_probe"] and not (raw_tls or {}).get("error"):
                try:
                    pref = await loop.run_in_executor(
                        None, check_server_cipher_preference, hostname, port
                    )
                    result.server_cipher_preference = pref
                except Exception as e:
                    logger.debug(f"[Pipeline] cipher preference check failed {hostname}: {e}")
        except Exception as e:
            logger.warning(f"[Pipeline] TLS scan failed for {hostname}: {e}")
            result.error = f"TLS scan error: {e}"

        # ── Certificate: full chain ───────────────────────────────────────────
        if self.cfg["deep_cert"]:
            try:
                from scanner.cert_analyzer import analyze_cert_chain
                loop = asyncio.get_event_loop()
                chain_result = await loop.run_in_executor(
                    None, analyze_cert_chain, hostname, port
                )
                if chain_result and not chain_result.get("error"):
                    # Store as dict on raw_tls so risk scorer can read it
                    if result.raw_tls:
                        result.raw_tls["cert_chain_deep"] = chain_result
            except Exception as e:
                logger.debug(f"[Pipeline] cert chain analysis failed {hostname}: {e}")

        # ── HTTP: security headers, cookies, redirects ────────────────────────
        try:
            from scanner.http_security_scanner import (
                scan_security_headers,
                map_redirect_chain,
                _analyze_cookies,
            )
            loop = asyncio.get_event_loop()
            http_result = await loop.run_in_executor(
                None, scan_security_headers, hostname, port
            )
            if http_result:
                from scanner.models import HTTPHeadersResult
                try:
                    result.http = HTTPHeadersResult(**{
                        k: v for k, v in http_result.items()
                        if k in HTTPHeadersResult.model_fields
                    })
                except Exception:
                    # Fallback: store partial data
                    result.http = HTTPHeadersResult(hostname=hostname)

                # WAF/CDN detection from headers
                try:
                    from scanner.tls_scanner import fingerprint_waf_cdn
                    raw_headers = {
                        h["name"]: h.get("value", "")
                        for h in (http_result.get("headers_found") or [])
                        if isinstance(h, dict) and "name" in h
                    }
                    waf = fingerprint_waf_cdn(raw_headers)
                    if waf:
                        result.waf_cdn = waf
                        if result.http:
                            result.http.waf_cdn = waf
                except Exception:
                    pass

            # Redirect chain (standard/deep)
            if self.cfg["redirect_chain"]:
                try:
                    chain = await loop.run_in_executor(
                        None, map_redirect_chain, hostname
                    )
                    if chain and result.http:
                        result.http.redirect_chain = chain
                except Exception as e:
                    logger.debug(f"[Pipeline] redirect chain failed {hostname}: {e}")

        except Exception as e:
            logger.debug(f"[Pipeline] HTTP scan failed {hostname}: {e}")

        # ── DNS: DNSSEC, CAA ─────────────────────────────────────────────────
        try:
            from scanner.dns_checks import check_dns_security
            from scanner.discovery import extract_root_domain
            loop = asyncio.get_event_loop()
            root = extract_root_domain(hostname)
            dns_result = await loop.run_in_executor(
                None, check_dns_security, root
            )
            if dns_result and not dns_result.get("error"):
                from scanner.models import DNSResult
                try:
                    result.dns = DNSResult(**{
                        k: v for k, v in dns_result.items()
                        if k in DNSResult.model_fields
                    })
                except Exception:
                    pass
        except Exception as e:
            logger.debug(f"[Pipeline] DNS check failed {hostname}: {e}")

        return result

    def _stage_scoring(
        self,
        host_results: List[HostScanResult],
    ):
        """Compute current security, quantum, and operational scores."""
        from scanner.risk_scorer import (
            score_current_security,
            score_quantum_readiness,
            score_operational,
        )

        # Convert HostScanResult objects to dict format the risk scorer expects
        raw_hosts = []
        for hr in host_results:
            h: Dict[str, Any] = {"hostname": hr.hostname}
            if hr.raw_tls:
                h.update(hr.raw_tls)
            if hr.http:
                try:
                    h["http"] = hr.http.model_dump()
                except Exception:
                    h["http"] = {}
            if hr.dns:
                try:
                    h["dns"] = hr.dns.model_dump()
                except Exception:
                    h["dns"] = {}
            raw_hosts.append(h)

        current_score, current_findings = score_current_security(raw_hosts)
        quantum_score, quantum_findings = score_quantum_readiness(raw_hosts)
        operational_score, operational_findings = score_operational(raw_hosts)

        all_findings_raw = current_findings + quantum_findings + operational_findings

        # Convert dataclass RiskFinding → model RiskFinding
        all_findings: List[RiskFinding] = []
        for f in all_findings_raw:
            try:
                all_findings.append(RiskFinding(
                    category=RiskCategory(f.category.value if hasattr(f.category, "value") else f.category),
                    severity=Severity(f.severity.value if hasattr(f.severity, "value") else f.severity),
                    title=f.title,
                    description=f.description,
                    hostname=getattr(f, "hostname", None),
                    remediation=getattr(f, "remediation", None),
                    source_module=getattr(f, "source_module", "risk_scorer"),
                ))
            except Exception:
                pass

        return current_score, quantum_score, operational_score, all_findings


# ── Public entry point ────────────────────────────────────────────────────────

async def run_scan(domain: str, mode: str = "standard") -> ScanSummary:
    """
    Single async entry point for a full domain scan.

    Args:
        domain: Target domain (e.g. "sbi.co.in")
        mode:   "quick" | "standard" | "deep"

    Returns:
        ScanSummary with all results, scores, findings, and coverage statement.
    """
    pipeline = ScanPipeline(domain=domain, mode=mode)
    return await pipeline.run()
