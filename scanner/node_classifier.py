# scanner/node_classifier.py
# Maps asset graph node types to scan module plans.
# Given a classified node, returns which scanner modules to run
# and with what priority (1 = highest).
#
# Used by the pipeline after crawler completes to decide what to probe.

from typing import Any, Dict, List

from scanner.asset_graph import AssetNode, NodeType

# A scan plan is an ordered list of module dicts:
#   {"module": str, "priority": int, "target": str, "port": int, ...}
ScanPlan = List[Dict[str, Any]]

# Keywords that suggest a hostname is an API endpoint
_API_KEYWORDS = ("api", "rest", "gw", "gateway", "v1", "v2", "v3", "openapi",
                 "swagger", "graphql", "oauth", "auth.", "sso.", "token.", "iam.")

# Keywords that suggest a hostname is a VPN endpoint
_VPN_KEYWORDS = ("vpn", "remote", "sslvpn", "ztna", "access.", "connect.",
                 "ra.", "pulse.", "anyconnect.", "gp.", "panorama.")


def classify_node(node: AssetNode) -> ScanPlan:
    """
    Return the ordered scan plan for this node.
    Returns [] for nodes that should not be actively probed (vendors, certs).
    """
    ntype = node.node_type

    if ntype == NodeType.HOSTNAME:
        return _plan_hostname(node)
    elif ntype == NodeType.DOMAIN:
        return _plan_domain(node)
    elif ntype == NodeType.IP:
        return _plan_ip(node)
    elif ntype == NodeType.VIP:
        return _plan_vip(node)
    elif ntype == NodeType.API_ROUTE:
        return _plan_api_route(node)
    elif ntype == NodeType.VPN_ENDPOINT:
        return _plan_vpn(node)
    elif ntype == NodeType.SERVICE:
        return _plan_service(node)
    # CERTIFICATE and VENDOR nodes are not actively probed
    return []


def _plan_hostname(node: AssetNode) -> ScanPlan:
    val = node.value.lower()
    port = node.metadata.get("port", 443)
    plan: ScanPlan = [
        {"module": "tls",  "priority": 1, "target": node.value, "port": port},
        {"module": "cert", "priority": 1, "target": node.value, "port": port},
        {"module": "http", "priority": 2, "target": node.value},
        {"module": "dns",  "priority": 3, "target": node.value},
    ]
    # Add API scanner if the hostname looks like an API endpoint
    if any(kw in val for kw in _API_KEYWORDS):
        plan.append({"module": "api", "priority": 2, "target": node.value})
    # Add VPN scanner if the hostname looks like a VPN endpoint
    if any(kw in val for kw in _VPN_KEYWORDS):
        plan.append({"module": "vpn", "priority": 2, "target": node.value})
    return sorted(plan, key=lambda x: x["priority"])


def _plan_domain(node: AssetNode) -> ScanPlan:
    return [
        {"module": "dns",  "priority": 1, "target": node.value},
        {"module": "tls",  "priority": 2, "target": node.value, "port": 443},
        {"module": "cert", "priority": 2, "target": node.value, "port": 443},
        {"module": "http", "priority": 3, "target": node.value},
    ]


def _plan_ip(node: AssetNode) -> ScanPlan:
    port = node.metadata.get("port", 443)
    return [
        {"module": "tls", "priority": 2, "target": node.value, "port": port},
    ]


def _plan_vip(node: AssetNode) -> ScanPlan:
    port = node.metadata.get("port", 443)
    return [
        {"module": "tls",  "priority": 1, "target": node.value, "port": port},
        {"module": "cert", "priority": 1, "target": node.value, "port": port},
        {"module": "http", "priority": 3, "target": node.value},
    ]


def _plan_api_route(node: AssetNode) -> ScanPlan:
    # API routes: extract host from value (e.g. "api.pnb.bank.in/v1")
    host = node.value.split("/")[0]
    return [
        {"module": "api",  "priority": 1, "target": host, "route": node.value},
        {"module": "tls",  "priority": 2, "target": host, "port": 443},
    ]


def _plan_vpn(node: AssetNode) -> ScanPlan:
    port = node.metadata.get("port", 443)
    return [
        {"module": "vpn", "priority": 1, "target": node.value},
        {"module": "tls", "priority": 2, "target": node.value, "port": port},
    ]


def _plan_service(node: AssetNode) -> ScanPlan:
    port = node.metadata.get("port", 443)
    return [
        {"module": "tls", "priority": 3, "target": node.value, "port": port},
    ]


def to_host_info(node: AssetNode) -> Dict[str, Any]:
    """
    Convert an asset node to the host_info dict format expected by the
    existing pipeline._scan_one_host() method.
    """
    return {
        "hostname": node.value,
        "ip": node.metadata.get("ip"),
        "port": node.metadata.get("port", 443),
        "node_id": node.id,
        "node_type": node.node_type.value,
        "endpoint_category": node.metadata.get("endpoint_category"),
        "zone": node.zone,
        "criticality": node.metadata.get("criticality"),
    }
