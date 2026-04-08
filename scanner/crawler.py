# scanner/crawler.py
# Frontier-based asset graph crawler for CryptoPulse.
#
# Starting from a root domain (e.g. pnb.bank.in) this module:
#   1. Seeds the graph from local inventory + internal connectors
#   2. Recursively expands each node using type-appropriate expanders:
#        DNS  → A/AAAA/CNAME/MX/SRV + banking brute-force wordlist
#        TLS  → certificate SANs → new hostname nodes
#        HTTP → page/JS link and API path extraction
#        VPN  → port fingerprinting
#        Connectors → internal system assets linked to discovered hosts
#   3. Returns a populated AssetGraph ready for classification + scanning
#
# The existing scanner modules (tls_scanner, http_security_scanner, etc.)
# are NOT called here — they run after crawl() in the pipeline as evidence
# collectors against the classified node list.

import asyncio
import ipaddress
import logging
import re
import socket
import ssl
from collections import deque
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Set

import aiohttp
import dns.resolver

from scanner.asset_graph import AssetEdge, AssetGraph, AssetNode, EdgeType, NodeType
from scanner.discovery import (
    ALLOW_PRIVATE_IPS,
    BANKING_SUBDOMAIN_WORDLIST,
    BLOCKED_RANGES,
    DOMAIN_REGEX,
    classify_vendor_role,
    extract_cdn_vendor,
    extract_root_domain,
    is_cdn_edge_domain,
    resolve_cname_chain,
)

logger = logging.getLogger("cryptopulse.crawler")

# Crawl depth limits per mode
_MODE_DEPTH = {"quick": 1, "standard": 2, "deep": 3, "aggressive": 4}
# Max nodes to expand before stopping (safety cap)
_MODE_MAX_NODES = {"quick": 100, "standard": 300, "deep": 600, "aggressive": 1200}
# Banking subdomain wordlist slice per mode
_MODE_WORDLIST_SLICE = {"quick": 20, "standard": 60, "deep": 150, "aggressive": None}

# API-like path regex for HTML/JS parsing
_API_PATH_RE = re.compile(
    r"""['"](/(?:api|rest|graphql|gql|v\d+|oauth|auth|openid|token|
    accounts?|payment|upi|neft|rtgs|kyc|aml|iam|connect)/[^'"<>\s]{0,120})['"]""",
    re.VERBOSE | re.IGNORECASE,
)
# Absolute URL regex for HTML/JS parsing
_ABS_URL_RE = re.compile(
    r"""https?://([a-zA-Z0-9\-]{1,63}(?:\.[a-zA-Z0-9\-]{1,63})*\.[a-zA-Z]{2,10})"""
    r"""(?:/[^'"<>\s]*)?""",
    re.IGNORECASE,
)
# CDN/analytics JS domains to ignore as vendors
_SKIP_VENDORS = frozenset({
    "google-analytics.com", "googletagmanager.com", "fonts.googleapis.com",
    "ajax.googleapis.com", "jquery.com", "cdn.jsdelivr.net", "unpkg.com",
    "cdnjs.cloudflare.com", "maxcdn.bootstrapcdn.com",
})


@dataclass
class FrontierItem:
    node_id: str
    depth: int
    reason: str


class AssetCrawler:
    """
    Frontier-based asset discovery and graph expansion engine.

    Usage:
        crawler = AssetCrawler("pnb.bank.in", mode="standard")
        graph = await crawler.crawl()
        hosts = crawler.get_scannable_hosts()  # list of host_info dicts
    """

    def __init__(
        self,
        domain: str,
        mode: str = "standard",
        scan_scope: str = "external",
    ):
        self.seed_domain = domain.strip().lower()
        self.root_domain = extract_root_domain(self.seed_domain)
        self.mode = mode if mode in _MODE_DEPTH else "standard"
        self.max_depth = _MODE_DEPTH[self.mode]
        self.max_nodes = _MODE_MAX_NODES[self.mode]

        # Scan scope: "external" | "internal" | "full"
        self.scan_scope = scan_scope if scan_scope in ("external", "internal", "full") else "external"
        self.scan_public = self.scan_scope in ("external", "full")
        self.scan_internal = self.scan_scope in ("internal", "full")

        self.graph = AssetGraph()
        self._frontier: deque = deque()
        self._expanded: Set[str] = set()
        self._resolver = self._build_resolver()

    # ── Public API ────────────────────────────────────────────────────────────

    async def crawl(self) -> AssetGraph:
        """Seed and expand the asset graph. Returns the populated graph."""
        await self._seed()
        await self._run_frontier()
        stats = self.graph.summary()
        logger.info(
            f"[Crawler] Complete for {self.seed_domain}: "
            f"{len(self.graph.nodes)} nodes, {len(self.graph.edges)} edges — {stats}"
        )
        return self.graph

    def get_scannable_hosts(self) -> List[Dict[str, Any]]:
        """
        Return host_info dicts for nodes the pipeline should actively probe.
        Covers HOSTNAME, VIP, DOMAIN, and VPN_ENDPOINT nodes.
        Filters by scan_scope:
          - external: only public-facing nodes (no internal/management zone)
          - internal: only internal/management zone nodes + nodes supporting public apps
          - full: all scannable nodes
        """
        from scanner.node_classifier import to_host_info
        scannable_types = {
            NodeType.HOSTNAME, NodeType.VIP, NodeType.DOMAIN, NodeType.VPN_ENDPOINT
        }
        hosts = []
        for n in self.graph.nodes.values():
            if n.node_type not in scannable_types:
                continue

            zone = (n.metadata or {}).get("zone", n.zone or "unknown")

            if self.scan_scope == "external":
                # Skip clearly internal nodes for external-only scans
                if zone in ("internal", "management"):
                    continue
            elif self.scan_scope == "internal":
                # For internal scans, include internal/management zone + nodes that support public apps
                if zone not in ("internal", "management") and not n.supports_public_app:
                    # Also include DMZ nodes since they bridge public/internal
                    if zone != "dmz":
                        continue

            host_info = to_host_info(n)
            host_info["zone"] = zone
            host_info["scan_scope"] = self.scan_scope
            hosts.append(host_info)

        return hosts

    # ── Seed ──────────────────────────────────────────────────────────────────

    async def _seed(self):
        """Build initial frontier from root domain + local inventory + connectors.
        Respects scan_scope: external skips connectors, internal prioritises connectors."""
        root_node = self.graph.add_node(
            NodeType.DOMAIN,
            self.root_domain,
            source="seed",
            depth=0,
            public_facing=True,
        )
        self._enqueue(root_node, 0, "root_domain_seed")

        if self.seed_domain != self.root_domain:
            seed_node = self.graph.add_node(
                NodeType.HOSTNAME,
                self.seed_domain,
                source="seed",
                depth=0,
                public_facing=True,
            )
            self.graph.add_edge(seed_node, root_node, EdgeType.SUBDOMAIN_OF, source="seed")
            self._enqueue(seed_node, 0, "seed_domain")

        # External/Full: seed from local asset inventory (public-facing assets)
        if self.scan_public:
            await self._seed_from_inventory(root_node)

        # Internal/Full: seed from internal system connectors (CMDB, DNS zones, LB, FW, PKI, SIEM, K8s)
        if self.scan_internal:
            await self._seed_from_connectors()
        elif self.scan_public:
            # Even external scans benefit from connector context (e.g. DNS zone data)
            await self._seed_from_connectors()

        logger.info(
            f"[Crawler] Seeded {len(self._frontier)} frontier items "
            f"for {self.seed_domain} (scope={self.scan_scope})"
        )

    async def _seed_from_inventory(self, root_node: AssetNode):
        """Load known assets from the offline local inventory files."""
        try:
            from scanner.local_asset_inventory import (
                get_api_endpoints,
                get_assets_for_domain,
                get_subdomains_for_domain,
                get_vpn_endpoints,
            )

            # Subdomains from DNS zone exports
            for sub in get_subdomains_for_domain(self.root_domain):
                if DOMAIN_REGEX.match(sub):
                    node = self.graph.add_node(
                        NodeType.HOSTNAME, sub,
                        source="inventory_subdomains", depth=1,
                    )
                    self.graph.add_edge(node, root_node, EdgeType.SUBDOMAIN_OF,
                                        source="inventory")
                    self._enqueue(node, 1, "inventory_subdomain")

            # Full assets from asset_inventory.json
            for asset in get_assets_for_domain(self.root_domain):
                hostname = (asset.get("hostname") or "").strip()
                ip = (asset.get("ip") or "").strip()
                svc = (asset.get("service_type") or "").lower()

                if hostname and DOMAIN_REGEX.match(hostname):
                    ntype = (
                        NodeType.VPN_ENDPOINT if svc == "vpn"
                        else NodeType.API_ROUTE if svc in ("api", "rest")
                        else NodeType.HOSTNAME
                    )
                    node = self.graph.add_node(
                        ntype, hostname,
                        source="asset_inventory", depth=1,
                        metadata={
                            "ip": ip,
                            "service_type": svc,
                            "environment": asset.get("environment"),
                            "criticality": asset.get("criticality"),
                            "owner": asset.get("owner"),
                            "vendors": asset.get("vendors", []),
                            "port": asset.get("port", 443),
                        },
                    )
                    self._enqueue(node, 1, "asset_inventory")

                if ip:
                    self._maybe_add_ip(ip, source="asset_inventory", depth=2,
                                       linked_host=hostname)

            # VPN endpoints
            for ep in get_vpn_endpoints(self.root_domain):
                val = ep.get("hostname") or ep.get("ip") or ""
                if val:
                    node = self.graph.add_node(
                        NodeType.VPN_ENDPOINT, val,
                        source="inventory_vpn", depth=1,
                        metadata=ep,
                    )
                    self._enqueue(node, 1, "inventory_vpn")

            # API endpoints
            for ep in get_api_endpoints(self.root_domain):
                hostname = ep.get("hostname") or ""
                if hostname and DOMAIN_REGEX.match(hostname):
                    node = self.graph.add_node(
                        NodeType.HOSTNAME, hostname,
                        source="inventory_api", depth=1,
                        metadata=ep,
                    )
                    self._enqueue(node, 1, "inventory_api")

        except Exception as e:
            logger.warning(f"[Crawler] Inventory seed failed: {e}")

    async def _seed_from_connectors(self):
        """Pull seed assets from enabled internal system connectors."""
        try:
            from scanner.connectors import ConnectorManager
            mgr = ConnectorManager()
            assets: List[dict] = await mgr.discover_all(self.root_domain)
            for asset in assets:
                self._ingest_asset(asset, depth=1, supports_public_app=True)
        except Exception as e:
            logger.warning(f"[Crawler] Connector seed failed: {e}")

    # ── Frontier loop ─────────────────────────────────────────────────────────

    def _enqueue(self, node: AssetNode, depth: int, reason: str):
        if node.id not in self._expanded and depth <= self.max_depth:
            self._frontier.append(FrontierItem(node.id, depth, reason))

    async def _run_frontier(self):
        expanded = 0
        while self._frontier and expanded < self.max_nodes:
            item = self._frontier.popleft()
            if item.node_id in self._expanded:
                continue
            self._expanded.add(item.node_id)

            node = self.graph.get_node_by_id(item.node_id)
            if not node:
                continue

            try:
                await self._expand(node, item.depth)
            except Exception as e:
                logger.debug(f"[Crawler] Expand error {node.value}: {e}")

            expanded += 1

        logger.info(f"[Crawler] Expanded {expanded} nodes")

    # ── Node expansion dispatcher ─────────────────────────────────────────────

    async def _expand(self, node: AssetNode, depth: int):
        ntype = node.node_type

        if ntype in (NodeType.DOMAIN, NodeType.HOSTNAME):
            await self._expand_dns(node, depth)
            if depth <= 2:
                await self._expand_tls(node, depth)
            if depth <= 1:
                await self._expand_http(node, depth)

        elif ntype == NodeType.VPN_ENDPOINT:
            await self._expand_vpn(node, depth)
            if depth <= 2:
                await self._expand_tls(node, depth)

        elif ntype in (NodeType.IP, NodeType.VIP):
            if depth <= 2:
                await self._expand_tls(node, depth)

        # For nodes that back public apps, query connectors for their support chain
        if node.supports_public_app and depth < self.max_depth:
            await self._expand_via_connectors(node, depth)

    # ── DNS expander ──────────────────────────────────────────────────────────

    async def _expand_dns(self, node: AssetNode, depth: int):
        val = node.value
        loop = asyncio.get_event_loop()

        # A / AAAA records
        def _resolve_a():
            ips = []
            for rtype in ("A", "AAAA"):
                try:
                    for rdata in self._resolver.resolve(val, rtype):
                        ips.append(str(rdata))
                except Exception:
                    pass
            return ips

        try:
            ips = await loop.run_in_executor(None, _resolve_a)
            for ip_str in ips:
                self._maybe_add_ip(ip_str, source="dns_a", depth=depth + 1,
                                   linked_host=val)
        except Exception:
            pass

        # CNAME chain
        try:
            chain = await resolve_cname_chain(val)
            await self._process_cname_chain(node, chain, depth)
        except Exception:
            pass

        # Banking subdomain brute-force only for root domain at depth 0
        if node.node_type == NodeType.DOMAIN and depth == 0:
            await self._brute_force_subdomains(node, depth, loop)

        # MX / SRV vendor mining at depth ≤ 1
        if depth <= 1:
            await self._mine_dns_records(node, val, depth, loop)

    async def _process_cname_chain(
        self, source_node: AssetNode, chain: List[str], depth: int
    ):
        prev = source_node
        for target in chain:
            if is_cdn_edge_domain(target):
                vendor_key = extract_cdn_vendor(target) or "cdn"
                vnode = self.graph.add_node(
                    NodeType.VENDOR, vendor_key,
                    source="cname_chain", depth=depth + 1,
                    metadata={"cname_target": target, "role": "CDN/Infrastructure"},
                )
                self.graph.add_edge(source_node, vnode, EdgeType.FRONTED_BY,
                                    confidence=0.9, source="cname_chain")
                break

            if not DOMAIN_REGEX.match(target):
                break

            target_root = extract_root_domain(target)
            if target_root == self.root_domain:
                tnode = self.graph.add_node(
                    NodeType.HOSTNAME, target,
                    source="cname_chain", depth=depth + 1,
                )
                self.graph.add_edge(prev, tnode, EdgeType.CNAME_TO, source="dns_cname")
                self._enqueue(tnode, depth + 1, "cname_same_domain")
                prev = tnode
            else:
                vnode = self.graph.add_node(
                    NodeType.VENDOR, target_root,
                    source="cname_chain", depth=depth + 1,
                    metadata={
                        "role": classify_vendor_role(target_root, source_node.value),
                        "confidence_source": "cname",
                    },
                )
                self.graph.add_edge(source_node, vnode, EdgeType.USES_VENDOR,
                                    confidence=0.7, source="cname_chain")
                break  # Don't follow into external domain

    async def _brute_force_subdomains(
        self, domain_node: AssetNode, depth: int, loop
    ):
        wordlist = BANKING_SUBDOMAIN_WORDLIST
        slice_end = _MODE_WORDLIST_SLICE.get(self.mode)
        if slice_end is not None:
            wordlist = wordlist[:slice_end]

        domain = domain_node.value
        semaphore = asyncio.Semaphore(20)

        async def try_word(word: str):
            target = f"{word}.{domain}"
            async with semaphore:
                try:
                    answers = await loop.run_in_executor(
                        None, lambda: self._resolver.resolve(target, "A")
                    )
                    for rdata in answers:
                        ip = str(rdata)
                        if self._ip_allowed(ip):
                            node = self.graph.add_node(
                                NodeType.HOSTNAME, target,
                                source="dns_brute_force", depth=depth + 1,
                            )
                            self.graph.add_edge(node, domain_node,
                                                EdgeType.SUBDOMAIN_OF,
                                                source="dns_brute_force")
                            self._maybe_add_ip(ip, source="dns_brute_force",
                                               depth=depth + 2, linked_host=target)
                            self._enqueue(node, depth + 1, "dns_brute_force")
                            return
                except Exception:
                    pass

        batch = 30
        for i in range(0, len(wordlist), batch):
            await asyncio.gather(*[try_word(w) for w in wordlist[i:i + batch]])
            await asyncio.sleep(0.05)

    async def _mine_dns_records(
        self, node: AssetNode, domain: str, depth: int, loop
    ):
        """Mine MX and SRV records for third-party vendor hints."""
        def _do_mine():
            found = []
            for rtype in ("MX", "SRV"):
                try:
                    for rdata in self._resolver.resolve(domain, rtype):
                        tgt = str(getattr(rdata, "exchange", None) or
                                  getattr(rdata, "target", "")).rstrip(".")
                        if tgt:
                            found.append((rtype, tgt))
                except Exception:
                    pass
            return found

        try:
            records = await loop.run_in_executor(None, _do_mine)
            for rtype, tgt in records:
                tgt_root = extract_root_domain(tgt)
                if tgt_root and tgt_root != self.root_domain:
                    vnode = self.graph.add_node(
                        NodeType.VENDOR, tgt_root,
                        source=f"dns_{rtype.lower()}", depth=depth + 1,
                        metadata={
                            "role": classify_vendor_role(tgt_root, domain),
                            "record": tgt,
                        },
                    )
                    self.graph.add_edge(node, vnode, EdgeType.USES_VENDOR,
                                        confidence=0.6,
                                        source=f"dns_{rtype.lower()}")
        except Exception as e:
            logger.debug(f"[Crawler:DNS-Mine] {domain}: {e}")

    # ── TLS / certificate expander ────────────────────────────────────────────

    async def _expand_tls(self, node: AssetNode, depth: int):
        """
        Open a TLS connection and extract certificate SANs.
        Each same-domain SAN → new HOSTNAME node queued for expansion.
        External SANs → VENDOR nodes.
        """
        hostname = node.value
        port = node.metadata.get("port", 443)
        loop = asyncio.get_event_loop()

        def _get_sans():
            try:
                ctx = ssl.create_default_context()
                ctx.check_hostname = False
                ctx.verify_mode = ssl.CERT_NONE
                with socket.create_connection((hostname, port), timeout=5) as raw:
                    with ctx.wrap_socket(raw, server_hostname=hostname) as tls:
                        cert = tls.getpeercert(binary_form=False)
                        if not cert:
                            return []
                        return [
                            v.lstrip("*.")
                            for field, v in cert.get("subjectAltName", [])
                            if field == "DNS" and v.lstrip("*.")
                        ]
            except Exception:
                return []

        try:
            sans = await loop.run_in_executor(None, _get_sans)
        except Exception:
            return

        if not sans:
            return

        cert_node = self.graph.add_node(
            NodeType.CERTIFICATE, f"{hostname}:{port}:cert",
            source="tls_probe", depth=depth + 1,
            metadata={"hostname": hostname, "port": port, "san_count": len(sans)},
        )
        self.graph.add_edge(node, cert_node, EdgeType.USES_CERT, source="tls_probe")

        for san in sans:
            if not DOMAIN_REGEX.match(san):
                continue
            san_root = extract_root_domain(san)
            if san_root == self.root_domain or san == self.root_domain:
                san_node = self.graph.add_node(
                    NodeType.HOSTNAME, san,
                    source="cert_san", depth=depth + 1,
                )
                self.graph.add_edge(cert_node, san_node, EdgeType.CERT_SAN,
                                    source="tls_probe")
                self._enqueue(san_node, depth + 1, "cert_san")
            else:
                vnode = self.graph.add_node(
                    NodeType.VENDOR, san_root,
                    source="cert_san", depth=depth + 1,
                    metadata={
                        "role": classify_vendor_role(san_root, hostname),
                        "confidence_source": "cert_san",
                        "san_hostname": san,
                    },
                )
                self.graph.add_edge(cert_node, vnode, EdgeType.CERT_SAN,
                                    confidence=0.8, source="cert_san")

    # ── HTTP / JS expander ────────────────────────────────────────────────────

    async def _expand_http(self, node: AssetNode, depth: int):
        """
        Fetch homepage and well-known paths. Parse HTML + JS for:
          - same-domain hostnames → new HOSTNAME nodes
          - API path patterns → API_ROUTE nodes
          - external domains → VENDOR nodes
        """
        hostname = node.value
        base = f"https://{hostname}"

        paths = [
            "/", "/robots.txt", "/sitemap.xml",
            "/.well-known/openid-configuration",
            "/swagger.json", "/openapi.json",
            "/api/v1", "/api/v2",
        ]

        api_paths: Set[str] = set()
        same_hosts: Set[str] = set()
        ext_domains: Set[str] = set()

        try:
            connector = aiohttp.TCPConnector(ssl=False, limit_per_host=4)
            async with aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=10),
                connector=connector,
            ) as session:
                for path in paths:
                    try:
                        async with session.get(
                            base + path,
                            allow_redirects=True,
                            max_redirects=3,
                        ) as resp:
                            if resp.status not in (200, 301, 302, 403):
                                continue
                            text = await resp.text(errors="ignore")
                            _extract_from_text(
                                text, hostname, self.root_domain,
                                same_hosts, ext_domains, api_paths,
                            )
                    except Exception:
                        pass
        except Exception as e:
            logger.debug(f"[Crawler:HTTP] {hostname}: {e}")
            return

        # API routes (cap at 15 per host to avoid noise)
        for path in list(api_paths)[:15]:
            route_val = f"{hostname}{path}"
            rnode = self.graph.add_node(
                NodeType.API_ROUTE, route_val,
                source="http_js_parse", depth=depth + 1,
                metadata={"host": hostname, "path": path},
            )
            self.graph.add_edge(node, rnode, EdgeType.ROUTED_TO, source="http_parse")

        # Same-domain hosts
        for host in same_hosts:
            if DOMAIN_REGEX.match(host) and host != hostname:
                hnode = self.graph.add_node(
                    NodeType.HOSTNAME, host,
                    source="http_link", depth=depth + 1,
                )
                self.graph.add_edge(node, hnode, EdgeType.CNAME_TO, source="http_link")
                self._enqueue(hnode, depth + 1, "http_link")

        # External vendor domains
        for ext in ext_domains:
            ext_root = extract_root_domain(ext)
            if ext_root and ext_root != self.root_domain and ext_root not in _SKIP_VENDORS:
                vnode = self.graph.add_node(
                    NodeType.VENDOR, ext_root,
                    source="http_js_reference", depth=depth + 1,
                    metadata={
                        "role": classify_vendor_role(ext_root, hostname),
                        "confidence_source": "http_reference",
                    },
                )
                self.graph.add_edge(node, vnode, EdgeType.USES_VENDOR,
                                    confidence=0.5, source="http_js")

    # ── VPN expander ──────────────────────────────────────────────────────────

    async def _expand_vpn(self, node: AssetNode, depth: int):
        """Probe typical VPN ports. Records open ports in node metadata."""
        hostname = node.value
        VPN_PORTS = [443, 4443, 8443, 10443, 500, 4500]
        loop = asyncio.get_event_loop()

        def _probe():
            open_ports = []
            for port in VPN_PORTS:
                try:
                    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                    s.settimeout(3)
                    if s.connect_ex((hostname, port)) == 0:
                        open_ports.append(port)
                    s.close()
                except Exception:
                    pass
            return open_ports

        try:
            open_ports = await loop.run_in_executor(None, _probe)
            if open_ports:
                node.metadata["open_vpn_ports"] = open_ports
                node.metadata["vpn_confirmed"] = True
        except Exception as e:
            logger.debug(f"[Crawler:VPN] {hostname}: {e}")

    # ── Connector-based internal expansion ────────────────────────────────────

    async def _expand_via_connectors(self, node: AssetNode, depth: int):
        """
        Ask internal connectors for assets related to a discovered public host.
        Adds BACKED_BY edges to represent internal support chain.
        This is what makes the scanner bank-grade vs a simple domain checker.
        """
        try:
            from scanner.connectors import ConnectorManager
            mgr = ConnectorManager()

            # Fetch all connector assets filtered to this domain
            # (ConnectorManager.discover_all filters by domain string match)
            assets: List[dict] = await mgr.discover_all(node.value)
            for asset in assets:
                child = self._ingest_asset(asset, depth=depth + 1,
                                           supports_public_app=True)
                if child and child.id != node.id:
                    self.graph.add_edge(
                        node, child, EdgeType.BACKED_BY,
                        confidence=0.85,
                        source=f"connector:{asset.get('source', 'connector')}",
                    )
        except Exception as e:
            logger.debug(f"[Crawler:Connectors] {node.value}: {e}")

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _build_resolver(self) -> dns.resolver.Resolver:
        r = dns.resolver.Resolver()
        r.timeout = 5
        r.lifetime = 5
        # Use system DNS first (knows internal zones in bank deployment).
        # The system nameservers are set by the OS/container config.
        # Fallback to 8.8.8.8 / 1.1.1.1 happens at the OS level.
        return r

    def _ip_allowed(self, ip_str: str) -> bool:
        try:
            ip = ipaddress.ip_address(ip_str)
            # Internal/full scope always allows private IPs (that's the whole point)
            if self.scan_internal or ALLOW_PRIVATE_IPS:
                return True
            return not any(ip in net for net in BLOCKED_RANGES)
        except ValueError:
            return False

    def _maybe_add_ip(
        self,
        ip_str: str,
        source: str,
        depth: int,
        linked_host: str = "",
    ) -> Optional[AssetNode]:
        if not self._ip_allowed(ip_str):
            return None
        ip_node = self.graph.add_node(
            NodeType.IP, ip_str, source=source, depth=depth,
        )
        if linked_host:
            h_node = (
                self.graph.get_node(NodeType.HOSTNAME, linked_host)
                or self.graph.get_node(NodeType.DOMAIN, linked_host)
                or self.graph.get_node(NodeType.VPN_ENDPOINT, linked_host)
            )
            if h_node:
                self.graph.add_edge(h_node, ip_node, EdgeType.RESOLVES_TO,
                                    source=source)
        return ip_node

    def _ingest_asset(
        self,
        asset: dict,
        depth: int,
        supports_public_app: bool = False,
    ) -> Optional[AssetNode]:
        """Convert a connector asset dict into a graph node."""
        hostname = (asset.get("hostname") or asset.get("name") or "").strip()
        ip = (asset.get("ip") or asset.get("address") or "").strip()
        svc = (asset.get("service_type") or asset.get("type") or "hostname").lower()

        ntype_map = {
            "vpn": NodeType.VPN_ENDPOINT,
            "api": NodeType.API_ROUTE,
            "vip": NodeType.VIP,
            "service": NodeType.SERVICE,
            "hostname": NodeType.HOSTNAME,
            "domain": NodeType.DOMAIN,
            "web": NodeType.HOSTNAME,
            "unknown": NodeType.HOSTNAME,
        }
        ntype = ntype_map.get(svc, NodeType.HOSTNAME)
        value = hostname or ip
        if not value:
            return None

        # Validate hostname format
        if ntype in (NodeType.HOSTNAME, NodeType.DOMAIN):
            if not DOMAIN_REGEX.match(value):
                try:
                    ipaddress.ip_address(value)
                    ntype = NodeType.IP
                except ValueError:
                    return None

        node = self.graph.add_node(
            ntype, value,
            source=asset.get("source", "connector"),
            depth=depth,
            metadata={k: v for k, v in asset.items()
                       if k not in ("hostname", "name", "ip", "address")},
            public_facing=asset.get("public_facing"),
            supports_public_app=supports_public_app or asset.get("supports_public_app"),
            zone=asset.get("zone"),
        )
        self._enqueue(node, depth, f"connector:{asset.get('source', 'unknown')}")
        return node


# ── URL/path extraction helpers ───────────────────────────────────────────────

def _extract_from_text(
    text: str,
    source_hostname: str,
    root_domain: str,
    same_hosts: Set[str],
    ext_domains: Set[str],
    api_paths: Set[str],
):
    """Parse HTML/JS text for hostnames and API paths."""
    # API-like paths
    for m in _API_PATH_RE.finditer(text):
        path = m.group(1)
        parts = path.strip("/").split("/")
        # Normalise: keep first two path segments, e.g. /api/v1
        api_paths.add("/" + "/".join(parts[:2]))

    # Absolute URLs
    for m in _ABS_URL_RE.finditer(text):
        host = m.group(1).lower().rstrip(".")
        if root_domain in host:
            same_hosts.add(host)
        else:
            ext_domains.add(host)
