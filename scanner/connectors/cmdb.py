"""
CryptoPulse — CMDB Connector
==============================
Pulls asset data from Configuration Management Databases.

Supported providers:
  - ServiceNow (REST Table API)
  - BMC Remedy (REST API)
  - Custom JSON export

Assets extracted: servers, applications, network devices with
IP addresses, hostnames, environments, and criticality levels.
"""

import logging
from typing import List, Optional
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.cmdb")


class CMDBConnector(BaseConnector):
    CONNECTOR_NAME = "cmdb"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        """Pull Configuration Items from CMDB REST API."""
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "servicenow":
            return await self._servicenow_discover(api_cfg, domain)
        elif provider == "bmc_remedy":
            return await self._bmc_discover(api_cfg, domain)
        else:
            logger.warning(f"[CMDB] Unknown provider: {provider}")
            return []

    async def _servicenow_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        ServiceNow Table API integration.
        GET /api/now/table/{table}?sysparm_query=...&sysparm_fields=...
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")
        table = api_cfg.get("table", "cmdb_ci_server")
        query = api_cfg.get("query", "operational_status=1")
        fields = api_cfg.get("fields", "name,ip_address,dns_domain,os,sys_class_name,operational_status,environment,business_criticality")
        batch_size = api_cfg.get("batch_size", 200)

        if not base_url or not username:
            logger.error("[CMDB] ServiceNow: missing base_url or username")
            return []

        import httpx
        import base64

        auth_header = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers = {
            "Authorization": f"Basic {auth_header}",
            "Accept": "application/json",
        }

        assets = []
        offset = 0
        tls_verify = api_cfg.get("tls_verify", True)

        while True:
            url = (
                f"{base_url}/api/now/table/{table}"
                f"?sysparm_query={query}"
                f"&sysparm_fields={fields}"
                f"&sysparm_limit={batch_size}"
                f"&sysparm_offset={offset}"
            )

            try:
                async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                    resp = await client.get(url, headers=headers)
                    resp.raise_for_status()
                    data = resp.json()
            except Exception as e:
                logger.error(f"[CMDB] ServiceNow API error: {e}")
                break

            records = data.get("result", [])
            if not records:
                break

            for ci in records:
                hostname = ci.get("name", "")
                ip = ci.get("ip_address", "")
                dns_domain = ci.get("dns_domain", "")

                if not hostname and not ip:
                    continue

                # Filter by domain if specified
                if domain:
                    if domain.lower() not in (hostname + dns_domain).lower():
                        continue

                # Map ServiceNow criticality to CryptoPulse levels
                sn_crit = ci.get("business_criticality", "").lower()
                crit_map = {
                    "1 - most critical": "critical",
                    "2 - somewhat critical": "high",
                    "3 - less critical": "medium",
                    "4 - not critical": "low",
                }
                criticality = crit_map.get(sn_crit, "medium")

                # Map environment
                sn_env = ci.get("environment", "").lower()
                env_map = {
                    "production": "production",
                    "development": "development",
                    "test": "staging",
                    "staging": "staging",
                    "dr": "dr",
                }
                environment = env_map.get(sn_env, "production")

                # Determine service type from CI class
                ci_class = ci.get("sys_class_name", "")
                svc_map = {
                    "cmdb_ci_web_server": "web",
                    "cmdb_ci_app_server": "application",
                    "cmdb_ci_linux_server": "server",
                    "cmdb_ci_win_server": "server",
                    "cmdb_ci_database": "database",
                    "cmdb_ci_lb": "load-balancer",
                    "cmdb_ci_firewall": "firewall",
                }
                service_type = svc_map.get(ci_class, "server")

                assets.append(make_asset(
                    hostname=hostname if hostname else ip,
                    ip=ip,
                    port=443,
                    service_type=service_type,
                    environment=environment,
                    source="cmdb:servicenow",
                    criticality=criticality,
                    tags=[ci_class, ci.get("os", "")],
                    dns_domain=dns_domain,
                    application=ci.get("u_application", ""),
                    cmdb_zone=ci.get("u_zone", ""),
                ))

            offset += batch_size
            if len(records) < batch_size:
                break

        logger.info(f"[CMDB] ServiceNow: discovered {len(assets)} assets")
        return assets

    async def _bmc_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """BMC Remedy REST API integration."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")

        if not base_url:
            logger.error("[CMDB] BMC Remedy: missing base_url")
            return []

        # BMC Remedy uses JWT token auth
        import httpx

        # 1. Get auth token
        try:
            async with httpx.AsyncClient(verify=False, timeout=self.timeout) as client:
                token_resp = await client.post(
                    f"{base_url}/api/jwt/login",
                    data={"username": username, "password": password}
                )
                token = token_resp.text.strip()
        except Exception as e:
            logger.error(f"[CMDB] BMC auth failed: {e}")
            return []

        headers = {"Authorization": f"AR-JWT {token}"}

        # 2. Query CIs
        assets = []
        try:
            async with httpx.AsyncClient(verify=False, timeout=self.timeout) as client:
                resp = await client.get(
                    f"{base_url}/api/arsys/v1/entry/AST:ComputerSystem",
                    headers=headers,
                    params={"q": "'Status'=\"Deployed\"", "limit": 500}
                )
                data = resp.json()
                for entry in data.get("entries", []):
                    vals = entry.get("values", {})
                    hostname = vals.get("Name", "")
                    ip = vals.get("IPAddress", "")
                    if domain and domain.lower() not in hostname.lower():
                        continue
                    if hostname or ip:
                        assets.append(make_asset(
                            hostname=hostname or ip,
                            ip=ip,
                            port=443,
                            service_type="server",
                            source="cmdb:bmc_remedy",
                            criticality=vals.get("Criticality", "medium").lower(),
                            environment=vals.get("Environment", "production").lower(),
                        ))
        except Exception as e:
            logger.error(f"[CMDB] BMC query failed: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read CMDB export from JSON file."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        records = data.get("assets", data.get("cis", data.get("records", [])))
        if isinstance(data, list):
            records = data

        for ci in records:
            hostname = ci.get("hostname", ci.get("name", ci.get("fqdn", "")))
            ip = ci.get("ip", ci.get("ip_address", ""))
            if not hostname and not ip:
                continue

            if domain and domain.lower() not in (hostname or "").lower():
                continue

            assets.append(make_asset(
                hostname=hostname or ip,
                ip=ip,
                port=ci.get("port", 443),
                service_type=ci.get("service_type", ci.get("ci_type", "server")),
                environment=ci.get("environment", "production"),
                source="cmdb:file",
                criticality=ci.get("criticality", ci.get("business_criticality", "medium")),
                tags=ci.get("tags", []),
            ))

        logger.info(f"[CMDB] File: loaded {len(assets)} assets")
        return assets
