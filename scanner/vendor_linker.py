# scanner/vendor_linker.py
# Vendor dependency graph builder.
#
# Correlates vendor evidence from multiple internal sources and adds
# VENDOR nodes + confidence-weighted USES_VENDOR / FRONTED_BY edges
# to the asset graph.
#
# Evidence source confidence weights (from handoff architecture agreement):
#   CMDB/procurement field          → 1.0
#   Firewall NAT/egress/tunnel      → 0.9
#   Load balancer backend mapping   → 0.85
#   API gateway upstream            → 0.85
#   PKI certificate / SAN           → 0.80
#   Kubernetes ingress/service      → 0.75
#   CNAME chain                     → 0.70
#   Asset inventory vendors[] field → 0.65
#   DNS MX / SPF records            → 0.60
#   SIEM single sighting            → 0.55
#   HTTP header / JS reference      → 0.50

import logging
from typing import Any, Dict, List, Optional

from scanner.asset_graph import AssetGraph, AssetNode, EdgeType, NodeType
from scanner.discovery import classify_vendor_role, extract_root_domain

logger = logging.getLogger("cryptopulse.vendor_linker")

# Confidence weights keyed by evidence source name
SOURCE_CONFIDENCE: Dict[str, float] = {
    "cmdb": 1.0,
    "firewall_nat": 0.9,
    "firewall_tunnel": 0.9,
    "firewall": 0.9,
    "load_balancer": 0.85,
    "api_gateway": 0.85,
    "pki": 0.80,
    "cert_san": 0.80,
    "kubernetes": 0.75,
    "cname_chain": 0.70,
    "asset_inventory": 0.65,
    "inventory_subdomains": 0.65,
    "dns_mx": 0.60,
    "dns_spf": 0.60,
    "siem": 0.55,
    "http_header": 0.50,
    "http_js": 0.50,
    "http_js_reference": 0.50,
    "http_link": 0.50,
}

_DEFAULT_CONFIDENCE = 0.50


def _source_confidence(source: str) -> float:
    # Partial match: e.g. "connector:firewall" → "firewall"
    src = source.lower()
    for key, val in SOURCE_CONFIDENCE.items():
        if key in src:
            return val
    return _DEFAULT_CONFIDENCE


class VendorLinker:
    """
    Builds and enriches the vendor dependency map in an AssetGraph.

    Usage:
        linker = VendorLinker(graph, root_domain="pnb.bank.in")
        summary = linker.link_vendors(connector_assets=[...])
    """

    def __init__(self, graph: AssetGraph, root_domain: str):
        self.graph = graph
        self.root_domain = root_domain.lower()
        # vendor_domain → list of evidence dicts
        self._evidence: Dict[str, List[Dict[str, Any]]] = {}

    def link_vendors(
        self,
        connector_assets: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Collect all vendor evidence from the graph and connector data,
        materialise VENDOR nodes and edges, return a summary.
        """
        self._collect_from_graph()
        if connector_assets:
            self._collect_from_connector_assets(connector_assets)
        self._materialise()
        return self._summary()

    # ── Evidence collection ───────────────────────────────────────────────────

    def _collect_from_graph(self):
        """Walk existing graph nodes and extract vendor evidence."""
        for node in list(self.graph.nodes.values()):
            # vendors[] field in asset metadata (from inventory / connectors)
            for vd in node.metadata.get("vendors", []):
                vd = (vd or "").strip().lower()
                if vd:
                    self._add(vd, {
                        "source": "asset_inventory",
                        "asset": node.value,
                        "evidence": f"vendors[] in asset metadata: {node.value}",
                    })

            # VENDOR nodes already in graph (from crawler's CNAME / cert / HTTP)
            if node.node_type == NodeType.VENDOR:
                src = node.sources[0] if node.sources else "graph"
                conf_src = node.metadata.get("confidence_source", src)
                self._add(node.value, {
                    "source": conf_src,
                    "asset": node.value,
                    "evidence": f"Discovered via crawler ({src})",
                    "role": node.metadata.get("role"),
                })

    def _collect_from_connector_assets(self, assets: List[Dict[str, Any]]):
        """Extract vendor relationships from connector-provided asset dicts."""
        for asset in assets:
            host = asset.get("hostname", "") or asset.get("name", "")
            connector = asset.get("source", "connector")

            # Generic vendors[] field
            for vd in asset.get("vendors", []):
                if vd:
                    self._add(vd, {
                        "source": connector,
                        "asset": host,
                        "evidence": f"vendors[] in {connector} asset: {host}",
                    })

            # API gateway upstreams
            for upstream in asset.get("upstreams", []):
                ur = extract_root_domain(upstream)
                if ur and ur != self.root_domain:
                    self._add(ur, {
                        "source": "api_gateway",
                        "asset": host,
                        "evidence": f"API gateway upstream: {upstream}",
                    })

            # Load balancer pool members
            for member in asset.get("pool_members", []):
                mr = extract_root_domain(member)
                if mr and mr != self.root_domain:
                    self._add(mr, {
                        "source": "load_balancer",
                        "asset": host,
                        "evidence": f"LB pool member: {member}",
                    })

            # Firewall NAT rules
            for nat in asset.get("nat_rules", []):
                dest = nat.get("destination") or nat.get("external_ip") or ""
                if "." in dest:
                    dr = extract_root_domain(dest)
                    if dr and dr != self.root_domain:
                        self._add(dr, {
                            "source": "firewall_nat",
                            "asset": host,
                            "evidence": f"Firewall NAT destination: {dest}",
                        })

            # Firewall IKE / VPN tunnels
            for gw in asset.get("ike_gateways", []):
                peer = gw.get("peer_address") or gw.get("vendor") or ""
                if peer:
                    pr = extract_root_domain(peer) if "." in peer else peer
                    if pr and pr != self.root_domain:
                        self._add(pr, {
                            "source": "firewall_tunnel",
                            "asset": host,
                            "evidence": f"IKE gateway peer: {peer}",
                        })

            # Kubernetes service external names / annotations
            for svc in asset.get("services", []):
                ext = svc.get("external_name") or ""
                if ext and "." in ext:
                    er = extract_root_domain(ext)
                    if er and er != self.root_domain:
                        self._add(er, {
                            "source": "kubernetes",
                            "asset": host,
                            "evidence": f"K8s external service: {ext}",
                        })

            # PKI issuer (external CA)
            issuer = asset.get("issuer") or asset.get("ca") or ""
            if issuer and "." in issuer:
                ir = extract_root_domain(issuer)
                if ir and ir != self.root_domain:
                    self._add(ir, {
                        "source": "pki",
                        "asset": host,
                        "evidence": f"PKI issuer: {issuer}",
                    })

    def _add(self, vendor_domain: str, evidence: Dict[str, Any]):
        vd = vendor_domain.strip(".").lower()
        if not vd or vd == self.root_domain:
            return
        self._evidence.setdefault(vd, []).append(evidence)

    # ── Materialisation ───────────────────────────────────────────────────────

    def _materialise(self):
        """Create / update VENDOR nodes and USES_VENDOR edges in the graph."""
        for vendor_domain, evidences in self._evidence.items():
            max_conf = max(_source_confidence(ev.get("source", "")) for ev in evidences)

            # Determine role from most confident evidence that has one
            role = None
            for ev in sorted(evidences,
                              key=lambda e: _source_confidence(e.get("source", "")),
                              reverse=True):
                if ev.get("role"):
                    role = ev["role"]
                    break
            if not role:
                role = classify_vendor_role(vendor_domain, "")

            # Upsert vendor node
            vnode = self.graph.get_node(NodeType.VENDOR, vendor_domain)
            if vnode:
                vnode.metadata.update({
                    "role": role,
                    "max_confidence": max_conf,
                    "evidence_count": len(evidences),
                    "evidence": evidences,
                })
            else:
                vnode = self.graph.add_node(
                    NodeType.VENDOR, vendor_domain,
                    source="vendor_linker",
                    metadata={
                        "role": role,
                        "max_confidence": max_conf,
                        "evidence_count": len(evidences),
                        "evidence": evidences,
                    },
                )

            # Add USES_VENDOR edges from each referenced asset
            seen_assets: set = set()
            for ev in evidences:
                asset_val = ev.get("asset", "").strip()
                if not asset_val or asset_val in seen_assets:
                    continue
                seen_assets.add(asset_val)
                conf = _source_confidence(ev.get("source", ""))

                # Try all node types that could be the source asset
                for ntype in (
                    NodeType.HOSTNAME, NodeType.DOMAIN, NodeType.VIP,
                    NodeType.API_ROUTE, NodeType.VPN_ENDPOINT, NodeType.SERVICE,
                ):
                    asset_node = self.graph.get_node(ntype, asset_val)
                    if asset_node:
                        self.graph.add_edge(
                            asset_node, vnode, EdgeType.USES_VENDOR,
                            confidence=conf,
                            source=ev.get("source", ""),
                            metadata={"evidence": ev.get("evidence", "")},
                        )
                        break

    # ── Summary ───────────────────────────────────────────────────────────────

    def _summary(self) -> Dict[str, Any]:
        vnodes = self.graph.nodes_by_type(NodeType.VENDOR)
        vendors = []
        for v in vnodes:
            vendors.append({
                "domain": v.value,
                "role": v.metadata.get("role", "Unknown"),
                "max_confidence": v.metadata.get("max_confidence", 0.0),
                "evidence_count": v.metadata.get("evidence_count", 0),
                "sources": list({
                    ev.get("source", "")
                    for ev in v.metadata.get("evidence", [])
                    if ev.get("source")
                }),
            })
        vendors.sort(key=lambda x: x["max_confidence"], reverse=True)
        return {
            "total_vendors": len(vnodes),
            "vendors": vendors,
        }


def build_vendor_summary(graph: AssetGraph) -> List[Dict[str, Any]]:
    """
    Quick helper: return a vendor list from whatever VENDOR nodes
    are already in the graph (without running full evidence collection).
    Used in pipeline reporting.
    """
    result = []
    for v in graph.nodes_by_type(NodeType.VENDOR):
        result.append({
            "domain": v.value,
            "role": v.metadata.get("role", "Third-party Service"),
            "confidence": v.metadata.get("max_confidence", v.confidence),
            "sources": v.sources,
            "evidence_count": v.metadata.get("evidence_count", len(v.sources)),
        })
    result.sort(key=lambda x: x["confidence"], reverse=True)
    return result
