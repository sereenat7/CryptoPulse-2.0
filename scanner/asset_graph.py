# scanner/asset_graph.py
# Asset graph data model for CryptoPulse discovery layer.
#
# Nodes represent any discoverable entity:
#   domain, hostname, IP, VIP, api_route, vpn_endpoint, certificate, vendor, service
#
# Edges represent relationships:
#   resolves_to, cname_to, uses_cert, backed_by, routed_to, nat_to,
#   uses_vendor, observed_in, subdomain_of, cert_san, provides_vpn,
#   ingress_for, fronted_by

import uuid
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Set


class NodeType(str, Enum):
    DOMAIN = "domain"
    HOSTNAME = "hostname"
    IP = "ip"
    VIP = "vip"                  # load balancer virtual IP
    API_ROUTE = "api_route"
    VPN_ENDPOINT = "vpn_endpoint"
    CERTIFICATE = "certificate"
    VENDOR = "vendor"
    SERVICE = "service"          # internal backend service


class EdgeType(str, Enum):
    RESOLVES_TO = "resolves_to"      # hostname → IP
    CNAME_TO = "cname_to"            # hostname → hostname (CNAME)
    USES_CERT = "uses_cert"          # hostname → certificate
    BACKED_BY = "backed_by"          # VIP/API → backend host/IP
    ROUTED_TO = "routed_to"          # API route → upstream service
    NAT_TO = "nat_to"                # firewall VIP → internal host
    USES_VENDOR = "uses_vendor"      # asset → vendor
    OBSERVED_IN = "observed_in"      # host → SIEM event domain
    SUBDOMAIN_OF = "subdomain_of"    # hostname → parent domain
    CERT_SAN = "cert_san"            # certificate → SAN hostname
    PROVIDES_VPN = "provides_vpn"    # vendor → VPN endpoint
    INGRESS_FOR = "ingress_for"      # K8s ingress → service
    FRONTED_BY = "fronted_by"        # asset → CDN/WAF vendor


@dataclass
class AssetNode:
    id: str
    node_type: NodeType
    value: str                           # domain name / IP / route / etc.
    public_facing: Optional[bool] = None
    supports_public_app: Optional[bool] = None  # internal system behind public app
    zone: Optional[str] = None           # DMZ / Internal / Management / Unknown
    confidence: float = 1.0              # 0.0–1.0
    sources: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)
    depth: int = 0                       # crawl depth at which this was discovered

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "node_type": self.node_type.value,
            "value": self.value,
            "public_facing": self.public_facing,
            "supports_public_app": self.supports_public_app,
            "zone": self.zone,
            "confidence": self.confidence,
            "sources": self.sources,
            "metadata": self.metadata,
            "depth": self.depth,
        }


@dataclass
class AssetEdge:
    from_id: str
    to_id: str
    edge_type: EdgeType
    confidence: float = 1.0
    source: str = ""
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "from_id": self.from_id,
            "to_id": self.to_id,
            "edge_type": self.edge_type.value,
            "confidence": self.confidence,
            "source": self.source,
            "metadata": self.metadata,
        }


class AssetGraph:
    """
    In-memory asset graph for CryptoPulse discovery.

    Nodes are indexed by (node_type, value.lower()) to prevent duplicates.
    Edges are deduplicated by (from_id, to_id, edge_type); multiple evidence
    sources for the same relationship are stored on the first edge's metadata.
    """

    def __init__(self):
        self.nodes: Dict[str, AssetNode] = {}     # id → AssetNode
        self._value_index: Dict[str, str] = {}    # "type:value" → id
        self.edges: List[AssetEdge] = []
        self._edge_set: Set[str] = set()          # "from:to:type" for dedup

    # ── Node operations ───────────────────────────────────────────────────────

    def _node_key(self, node_type: NodeType, value: str) -> str:
        return f"{node_type.value}:{value.lower().strip('.')}"

    def add_node(
        self,
        node_type: NodeType,
        value: str,
        source: str = "",
        depth: int = 0,
        public_facing: Optional[bool] = None,
        supports_public_app: Optional[bool] = None,
        zone: Optional[str] = None,
        confidence: float = 1.0,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AssetNode:
        """
        Add a node to the graph, or update an existing node if already present.
        Returns the node (new or existing).
        """
        key = self._node_key(node_type, value)
        if key in self._value_index:
            node = self.nodes[self._value_index[key]]
            # Merge source
            if source and source not in node.sources:
                node.sources.append(source)
            # Update depth if discovered shallower
            if depth < node.depth:
                node.depth = depth
            # Merge metadata
            if metadata:
                node.metadata.update(metadata)
            # Update optional fields only if not already set
            if public_facing is not None and node.public_facing is None:
                node.public_facing = public_facing
            if supports_public_app is not None and node.supports_public_app is None:
                node.supports_public_app = supports_public_app
            if zone is not None and node.zone is None:
                node.zone = zone
            return node

        node_id = str(uuid.uuid4())[:12]
        node = AssetNode(
            id=node_id,
            node_type=node_type,
            value=value,
            public_facing=public_facing,
            supports_public_app=supports_public_app,
            zone=zone,
            confidence=confidence,
            sources=[source] if source else [],
            metadata=metadata or {},
            depth=depth,
        )
        self.nodes[node_id] = node
        self._value_index[key] = node_id
        return node

    def get_node(self, node_type: NodeType, value: str) -> Optional[AssetNode]:
        key = self._node_key(node_type, value)
        node_id = self._value_index.get(key)
        return self.nodes.get(node_id) if node_id else None

    def get_node_by_id(self, node_id: str) -> Optional[AssetNode]:
        return self.nodes.get(node_id)

    def nodes_by_type(self, node_type: NodeType) -> List[AssetNode]:
        return [n for n in self.nodes.values() if n.node_type == node_type]

    # ── Edge operations ───────────────────────────────────────────────────────

    def add_edge(
        self,
        from_node: AssetNode,
        to_node: AssetNode,
        edge_type: EdgeType,
        confidence: float = 1.0,
        source: str = "",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Optional[AssetEdge]:
        """
        Add a directed edge. Silently deduplicates by (from, to, type).
        Returns the new edge, or None if it already existed.
        """
        dedup_key = f"{from_node.id}:{to_node.id}:{edge_type.value}"
        if dedup_key in self._edge_set:
            return None
        self._edge_set.add(dedup_key)
        edge = AssetEdge(
            from_id=from_node.id,
            to_id=to_node.id,
            edge_type=edge_type,
            confidence=confidence,
            source=source,
            metadata=metadata or {},
        )
        self.edges.append(edge)
        return edge

    def get_neighbors(
        self,
        node: AssetNode,
        edge_type: Optional[EdgeType] = None,
    ) -> List[AssetNode]:
        """Return all nodes reachable via outgoing edges from this node."""
        result = []
        for edge in self.edges:
            if edge.from_id == node.id:
                if edge_type is None or edge.edge_type == edge_type:
                    n = self.nodes.get(edge.to_id)
                    if n:
                        result.append(n)
        return result

    # ── Serialisation ─────────────────────────────────────────────────────────

    def to_dict(self) -> Dict[str, Any]:
        type_counts = {nt.value: 0 for nt in NodeType}
        for n in self.nodes.values():
            type_counts[n.node_type.value] += 1

        return {
            "nodes": [n.to_dict() for n in self.nodes.values()],
            "edges": [e.to_dict() for e in self.edges],
            "stats": {
                "node_count": len(self.nodes),
                "edge_count": len(self.edges),
                "node_types": type_counts,
            },
        }

    def summary(self) -> Dict[str, int]:
        """Quick node-type count summary for logging."""
        counts: Dict[str, int] = {}
        for n in self.nodes.values():
            counts[n.node_type.value] = counts.get(n.node_type.value, 0) + 1
        return counts
