"""
CryptoPulse — Internal System Connectors
==========================================
Unified connector framework for pulling asset and crypto data from
bank-internal systems: CMDB, DNS, API Gateway, Load Balancer,
Firewall, PKI, SIEM, and Kubernetes.

Each connector:
  1. Reads config from config/connectors.yaml
  2. Connects to the internal system (API mode) or reads exported files (file mode)
  3. Returns normalized assets in CryptoPulse's standard format
  4. Feeds into the scanning pipeline for both internal + external scanning

Usage:
    from scanner.connectors import ConnectorManager
    mgr = ConnectorManager()
    assets = await mgr.discover_all()
    health = mgr.health_check()
"""

import os
import json
import logging
import asyncio
import ipaddress
from pathlib import Path
from typing import Dict, List, Optional, Any
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.connectors")

# ── Lazy YAML loader (PyYAML optional) ─────────────────────
def _load_yaml(path: str) -> dict:
    """Load YAML config, fallback to basic parsing if PyYAML unavailable."""
    try:
        import yaml
        with open(path) as f:
            return yaml.safe_load(f) or {}
    except ImportError:
        # Minimal YAML-like parser for simple key-value configs
        logger.warning("PyYAML not installed; using basic config parser")
        return _basic_yaml_parse(path)
    except FileNotFoundError:
        logger.warning(f"Connector config not found: {path}")
        return {}

def _basic_yaml_parse(path: str) -> dict:
    """Very basic YAML parser for flat structures — fallback only."""
    result = {}
    try:
        with open(path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if ":" in line and not line.endswith(":"):
                    k, v = line.split(":", 1)
                    k = k.strip()
                    v = v.strip().strip('"').strip("'")
                    if v.lower() in ("true", "false"):
                        v = v.lower() == "true"
                    result[k] = v
    except Exception:
        pass
    return result

def _env_substitute(value: str) -> str:
    """Replace ${ENV_VAR} patterns with environment variable values."""
    if not isinstance(value, str):
        return value
    import re
    def replacer(match):
        env_var = match.group(1)
        return os.environ.get(env_var, "")
    return re.sub(r'\$\{(\w+)\}', replacer, value)

def _resolve_config(cfg: dict) -> dict:
    """Recursively resolve environment variables in config values."""
    resolved = {}
    for k, v in cfg.items():
        if isinstance(v, dict):
            resolved[k] = _resolve_config(v)
        elif isinstance(v, list):
            resolved[k] = [_env_substitute(x) if isinstance(x, str) else x for x in v]
        elif isinstance(v, str):
            resolved[k] = _env_substitute(v)
        else:
            resolved[k] = v
    return resolved

# ── Standard Asset Format ──────────────────────────────────
def make_asset(
    hostname: str,
    ip: str = "",
    port: int = 443,
    service_type: str = "unknown",
    environment: str = "production",
    source: str = "unknown",
    criticality: str = "medium",
    zone: str = "internal",
    **extra
) -> dict:
    """Create a normalized asset dict for the scanning pipeline."""
    return {
        "hostname": hostname,
        "ip": ip,
        "port": port,
        "service_type": service_type,
        "environment": environment,
        "source": source,
        "criticality": criticality,
        "zone": zone,
        "discovered_at": datetime.now(timezone.utc).isoformat(),
        "tags": extra.get("tags", []),
        "metadata": {k: v for k, v in extra.items() if k != "tags"},
    }


# ── Network Zone Classifier ───────────────────────────────
class ZoneClassifier:
    """Classify IP addresses into network zones (DMZ, internal, management)."""

    def __init__(self, zone_config: dict):
        self.zones = {}
        for zone_name, zone_def in zone_config.items():
            cidrs = zone_def.get("cidrs", [])
            networks = []
            for cidr in cidrs:
                try:
                    networks.append(ipaddress.ip_network(cidr, strict=False))
                except ValueError:
                    pass
            self.zones[zone_name] = {
                "networks": networks,
                "label": zone_def.get("label", zone_name),
            }

    def classify(self, ip_str: str) -> str:
        """Return zone name for an IP address, or 'unknown'."""
        if not ip_str:
            return "unknown"
        try:
            ip = ipaddress.ip_address(ip_str)
        except ValueError:
            return "unknown"
        for zone_name, zone_def in self.zones.items():
            for net in zone_def["networks"]:
                if ip in net:
                    return zone_name
        return "external" if not ip.is_private else "unknown"


# ── Connector Manager ─────────────────────────────────────
class ConnectorManager:
    """
    Orchestrates all internal system connectors.

    Usage:
        mgr = ConnectorManager()
        assets = await mgr.discover_all()
        health = mgr.health_check()
    """

    CONFIG_PATH = Path(__file__).resolve().parent.parent.parent / "config" / "connectors.yaml"

    def __init__(self, config_path: str = None):
        self.config_path = Path(config_path) if config_path else self.CONFIG_PATH
        self.raw_config = _load_yaml(str(self.config_path))
        self.config = _resolve_config(self.raw_config)
        self.global_cfg = self.config.get("global", {})
        self.connector_cfg = self.config.get("connectors", {})
        self.zone_classifier = ZoneClassifier(
            self.global_cfg.get("network_zones", {})
        )
        self._cache: Dict[str, List[dict]] = {}
        self._cache_ts: Dict[str, float] = {}
        self._connectors = self._init_connectors()

    def _init_connectors(self) -> Dict[str, "BaseConnector"]:
        """Initialize enabled connectors."""
        from scanner.connectors.cmdb import CMDBConnector
        from scanner.connectors.dns_zone import DNSZoneConnector
        from scanner.connectors.api_gateway import APIGatewayConnector
        from scanner.connectors.load_balancer import LoadBalancerConnector
        from scanner.connectors.firewall import FirewallConnector
        from scanner.connectors.pki import PKIConnector
        from scanner.connectors.siem import SIEMConnector
        from scanner.connectors.kubernetes import KubernetesConnector

        connector_classes = {
            "cmdb": CMDBConnector,
            "dns": DNSZoneConnector,
            "api_gateway": APIGatewayConnector,
            "load_balancer": LoadBalancerConnector,
            "firewall": FirewallConnector,
            "pki": PKIConnector,
            "siem": SIEMConnector,
            "kubernetes": KubernetesConnector,
        }

        active = {}
        for name, cls in connector_classes.items():
            cfg = self.connector_cfg.get(name, {})
            if cfg.get("enabled", False):
                try:
                    active[name] = cls(cfg, self.global_cfg)
                    logger.info(f"Connector [{name}] initialized (mode={cfg.get('mode', 'file')})")
                except Exception as e:
                    logger.error(f"Connector [{name}] failed to init: {e}")
            else:
                logger.debug(f"Connector [{name}] disabled")

        return active

    async def discover_all(self, domain: str = None) -> List[dict]:
        """
        Run all enabled connectors and return unified asset list.
        Each asset is zone-classified and deduplicated.
        """
        cache_ttl = self.global_cfg.get("cache_ttl", 1800)
        cache_key = f"all_{domain or 'global'}"

        # Check cache
        if self.global_cfg.get("cache_enabled", True):
            if cache_key in self._cache:
                age = asyncio.get_event_loop().time() - self._cache_ts.get(cache_key, 0)
                if age < cache_ttl:
                    logger.debug(f"Returning cached assets ({len(self._cache[cache_key])} items)")
                    return self._cache[cache_key]

        max_concurrent = self.global_cfg.get("max_concurrent", 3)
        semaphore = asyncio.Semaphore(max_concurrent)

        async def run_connector(name, connector):
            async with semaphore:
                try:
                    logger.info(f"Running connector [{name}]...")
                    assets = await connector.discover(domain)
                    logger.info(f"Connector [{name}] returned {len(assets)} assets")
                    return name, assets
                except Exception as e:
                    logger.error(f"Connector [{name}] error: {e}")
                    return name, []

        tasks = [
            run_connector(name, conn)
            for name, conn in self._connectors.items()
        ]

        results = await asyncio.gather(*tasks)

        # Merge and deduplicate
        all_assets = []
        seen = set()
        for name, assets in results:
            for asset in assets:
                # Zone-classify
                ip = asset.get("ip", "")
                if ip:
                    asset["zone"] = self.zone_classifier.classify(ip)

                # Deduplicate by hostname:port
                key = f"{asset.get('hostname', '')}:{asset.get('port', 443)}"
                if key not in seen:
                    seen.add(key)
                    all_assets.append(asset)
                else:
                    # Merge metadata from duplicate sources
                    for existing in all_assets:
                        if f"{existing.get('hostname', '')}:{existing.get('port', 443)}" == key:
                            existing.setdefault("sources", [existing["source"]])
                            if asset["source"] not in existing["sources"]:
                                existing["sources"].append(asset["source"])
                            break

        # Filter by domain if specified
        if domain:
            domain_lower = domain.lower()
            all_assets = [
                a for a in all_assets
                if domain_lower in a.get("hostname", "").lower()
                or domain_lower in a.get("metadata", {}).get("dns_domain", "").lower()
                or not domain  # include all if no domain filter
            ]

        # Cache
        if self.global_cfg.get("cache_enabled", True):
            self._cache[cache_key] = all_assets
            self._cache_ts[cache_key] = asyncio.get_event_loop().time()

        logger.info(f"Total discovered assets: {len(all_assets)} (from {len(self._connectors)} connectors)")
        return all_assets

    async def discover_by_connector(self, connector_name: str, domain: str = None) -> List[dict]:
        """Run a single connector by name."""
        conn = self._connectors.get(connector_name)
        if not conn:
            return []
        try:
            return await conn.discover(domain)
        except Exception as e:
            logger.error(f"Connector [{connector_name}] error: {e}")
            return []

    def health_check(self) -> dict:
        """Return health status of all connectors."""
        statuses = {}
        all_connectors = [
            "cmdb", "dns", "api_gateway", "load_balancer",
            "firewall", "pki", "siem", "kubernetes"
        ]
        for name in all_connectors:
            cfg = self.connector_cfg.get(name, {})
            enabled = cfg.get("enabled", False)
            if not enabled:
                statuses[name] = {
                    "status": "disabled",
                    "mode": cfg.get("mode", "file"),
                    "provider": cfg.get("provider", "unknown"),
                }
            elif name in self._connectors:
                conn = self._connectors[name]
                statuses[name] = {
                    "status": "ready",
                    "mode": cfg.get("mode", "file"),
                    "provider": cfg.get("provider", "unknown"),
                    "last_run": getattr(conn, "_last_run", None),
                    "last_count": getattr(conn, "_last_count", 0),
                }
            else:
                statuses[name] = {
                    "status": "error",
                    "mode": cfg.get("mode", "file"),
                    "provider": cfg.get("provider", "unknown"),
                }

        enabled_count = sum(1 for s in statuses.values() if s["status"] == "ready")
        return {
            "overall": "healthy" if enabled_count > 0 else "no_connectors",
            "enabled_count": enabled_count,
            "total_count": len(all_connectors),
            "connectors": statuses,
            "zone_classifier": {
                "zones": list(self.zone_classifier.zones.keys()),
            },
        }

    def get_enabled_connectors(self) -> List[str]:
        """Return list of enabled connector names."""
        return list(self._connectors.keys())

    def classify_zone(self, ip: str) -> str:
        """Classify an IP into a network zone."""
        return self.zone_classifier.classify(ip)


# ── Base Connector Class ───────────────────────────────────
class BaseConnector:
    """Abstract base for all connectors."""

    CONNECTOR_NAME = "base"

    def __init__(self, config: dict, global_config: dict):
        self.config = config
        self.global_config = global_config
        self.mode = config.get("mode", "file")
        self.provider = config.get("provider", "unknown")
        self.timeout = global_config.get("timeout", 30)
        self._last_run = None
        self._last_count = 0

    async def discover(self, domain: str = None) -> List[dict]:
        """Discover assets. Override in subclass."""
        self._last_run = datetime.now(timezone.utc).isoformat()
        if self.mode == "file":
            assets = await self._discover_from_file(domain)
        else:
            assets = await self._discover_from_api(domain)
        self._last_count = len(assets)
        return assets

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        """Override: pull assets from live API."""
        raise NotImplementedError(f"{self.CONNECTOR_NAME} API mode not implemented")

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Override: read assets from exported file."""
        raise NotImplementedError(f"{self.CONNECTOR_NAME} file mode not implemented")

    def _load_json_file(self, path_key: str = "path") -> dict:
        """Helper: load a JSON file from config path."""
        file_cfg = self.config.get("file", {})
        file_path = file_cfg.get(path_key, "")
        if not file_path:
            return {}
        # Resolve relative to project root
        full_path = Path(__file__).resolve().parent.parent.parent / file_path
        if not full_path.exists():
            logger.warning(f"[{self.CONNECTOR_NAME}] File not found: {full_path}")
            return {}
        try:
            with open(full_path) as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"[{self.CONNECTOR_NAME}] Failed to load {full_path}: {e}")
            return {}

    async def _http_get(self, url: str, headers: dict = None, verify: bool = True) -> dict:
        """Helper: async HTTP GET request."""
        import httpx
        try:
            async with httpx.AsyncClient(verify=verify, timeout=self.timeout) as client:
                resp = await client.get(url, headers=headers or {})
                resp.raise_for_status()
                return resp.json()
        except Exception as e:
            logger.error(f"[{self.CONNECTOR_NAME}] HTTP GET {url}: {e}")
            return {}

    async def _http_post(self, url: str, data: dict = None, headers: dict = None, verify: bool = True) -> dict:
        """Helper: async HTTP POST request."""
        import httpx
        try:
            async with httpx.AsyncClient(verify=verify, timeout=self.timeout) as client:
                resp = await client.post(url, json=data, headers=headers or {})
                resp.raise_for_status()
                return resp.json()
        except Exception as e:
            logger.error(f"[{self.CONNECTOR_NAME}] HTTP POST {url}: {e}")
            return {}
