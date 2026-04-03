"""
CryptoPulse — API Gateway Connector
=====================================
Discovers API routes, upstream services, and TLS configurations
from API gateway management interfaces.

Supported providers:
  - Kong (Admin API)
  - F5 BIG-IP (iControl REST)
  - Apigee (Management API)
  - AWS API Gateway (boto3)
  - Custom JSON export
"""

import logging
from typing import List
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.api_gateway")


class APIGatewayConnector(BaseConnector):
    CONNECTOR_NAME = "api_gateway"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "kong":
            return await self._kong_discover(api_cfg, domain)
        elif provider == "f5":
            return await self._f5_discover(api_cfg, domain)
        elif provider == "apigee":
            return await self._apigee_discover(api_cfg, domain)
        else:
            logger.warning(f"[API-GW] Unknown provider: {provider}")
            return []

    async def _kong_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Kong Admin API integration.
        Discovers: routes, services, upstreams, certificates, plugins.
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        api_key = api_cfg.get("api_key", "")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        import httpx
        headers = {}
        if api_key:
            headers["apikey"] = api_key

        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # 1. Get all services (backends)
                services_resp = await client.get(f"{base_url}/services", headers=headers)
                services = services_resp.json().get("data", [])

                for svc in services:
                    host = svc.get("host", "")
                    port = svc.get("port", 443)
                    protocol = svc.get("protocol", "https")
                    name = svc.get("name", "")

                    if not host:
                        continue
                    if domain and domain.lower() not in host.lower():
                        continue

                    assets.append(make_asset(
                        hostname=host,
                        ip="",
                        port=port,
                        service_type="api",
                        source="api_gateway:kong",
                        criticality="high",
                        kong_service_name=name,
                        kong_protocol=protocol,
                        kong_service_id=svc.get("id", ""),
                        tls_enabled=protocol == "https",
                    ))

                # 2. Get all routes (exposed paths)
                routes_resp = await client.get(f"{base_url}/routes", headers=headers)
                routes = routes_resp.json().get("data", [])

                route_info = []
                for route in routes:
                    route_info.append({
                        "id": route.get("id"),
                        "paths": route.get("paths", []),
                        "hosts": route.get("hosts", []),
                        "protocols": route.get("protocols", []),
                        "service_id": route.get("service", {}).get("id"),
                        "strip_path": route.get("strip_path", True),
                    })

                # 3. Get upstreams (load-balanced targets)
                upstreams_resp = await client.get(f"{base_url}/upstreams", headers=headers)
                upstreams = upstreams_resp.json().get("data", [])

                for upstream in upstreams:
                    upstream_name = upstream.get("name", "")
                    upstream_id = upstream.get("id", "")

                    # Get targets for this upstream
                    targets_resp = await client.get(
                        f"{base_url}/upstreams/{upstream_id}/targets", headers=headers
                    )
                    targets = targets_resp.json().get("data", [])

                    for target in targets:
                        target_str = target.get("target", "")
                        if ":" in target_str:
                            t_host, t_port = target_str.rsplit(":", 1)
                            t_port = int(t_port) if t_port.isdigit() else 443
                        else:
                            t_host = target_str
                            t_port = 443

                        if domain and domain.lower() not in t_host.lower():
                            continue

                        assets.append(make_asset(
                            hostname=t_host,
                            ip="",
                            port=t_port,
                            service_type="api-upstream",
                            source="api_gateway:kong",
                            criticality="high",
                            kong_upstream=upstream_name,
                            kong_weight=target.get("weight", 100),
                        ))

                # 4. Get certificates (TLS certs managed by Kong)
                certs_resp = await client.get(f"{base_url}/certificates", headers=headers)
                certs = certs_resp.json().get("data", [])

                for cert in certs:
                    snis = cert.get("snis", [])
                    for sni in snis:
                        sni_name = sni if isinstance(sni, str) else sni.get("name", "")
                        if sni_name:
                            assets.append(make_asset(
                                hostname=sni_name,
                                ip="",
                                port=443,
                                service_type="tls-termination",
                                source="api_gateway:kong:cert",
                                criticality="high",
                                kong_cert_id=cert.get("id", ""),
                            ))

        except Exception as e:
            logger.error(f"[API-GW] Kong error: {e}")

        logger.info(f"[API-GW] Kong: discovered {len(assets)} assets, {len(routes)} routes")
        return assets

    async def _f5_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        F5 BIG-IP iControl REST API.
        Discovers virtual servers with TLS profiles.
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")
        partition = api_cfg.get("partition", "Common")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        import httpx
        import base64

        auth = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers = {"Authorization": f"Basic {auth}"}

        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # Get virtual servers
                resp = await client.get(
                    f"{base_url}/mgmt/tm/ltm/virtual",
                    headers=headers,
                    params={"$filter": f"partition eq {partition}"}
                )
                virtuals = resp.json().get("items", [])

                for vs in virtuals:
                    destination = vs.get("destination", "")
                    # Parse /partition/ip:port format
                    parts = destination.split("/")[-1]
                    if ":" in parts:
                        ip, port = parts.rsplit(":", 1)
                        port = int(port) if port.isdigit() else 443
                    else:
                        ip = parts
                        port = 443

                    name = vs.get("name", "")
                    pool = vs.get("pool", "")

                    # Check for SSL profiles
                    ssl_profiles = vs.get("profilesReference", {}).get("items", [])
                    has_tls = any("clientssl" in p.get("name", "").lower() or
                                  "serverssl" in p.get("name", "").lower()
                                  for p in ssl_profiles)

                    assets.append(make_asset(
                        hostname=name,
                        ip=ip,
                        port=port,
                        service_type="virtual-server",
                        source="api_gateway:f5",
                        criticality="high",
                        f5_pool=pool,
                        f5_has_tls=has_tls,
                        f5_ssl_profiles=[p.get("name") for p in ssl_profiles],
                    ))

                # Get pool members (backend servers)
                pools_resp = await client.get(
                    f"{base_url}/mgmt/tm/ltm/pool",
                    headers=headers,
                    params={"expandSubcollections": "true"}
                )
                pools = pools_resp.json().get("items", [])

                for pool in pools:
                    members = pool.get("membersReference", {}).get("items", [])
                    for member in members:
                        m_name = member.get("name", "")
                        m_addr = member.get("address", "")
                        if ":" in m_name:
                            _, m_port = m_name.rsplit(":", 1)
                            m_port = int(m_port) if m_port.isdigit() else 443
                        else:
                            m_port = 443

                        assets.append(make_asset(
                            hostname=m_name.split(":")[0],
                            ip=m_addr,
                            port=m_port,
                            service_type="pool-member",
                            source="api_gateway:f5",
                            f5_pool=pool.get("name", ""),
                            f5_member_state=member.get("state", ""),
                        ))

        except Exception as e:
            logger.error(f"[API-GW] F5 error: {e}")

        return assets

    async def _apigee_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Apigee Management API integration."""
        base_url = api_cfg.get("base_url", "https://api.enterprise.apigee.com/v1").rstrip("/")
        org = api_cfg.get("org", "")
        token = api_cfg.get("api_key", "")

        if not org or not token:
            return []

        headers = {"Authorization": f"Bearer {token}"}
        assets = []

        try:
            # Get API proxies
            data = await self._http_get(
                f"{base_url}/organizations/{org}/apis",
                headers=headers,
                verify=False
            )
            for proxy_name in (data if isinstance(data, list) else []):
                # Get proxy details
                proxy_detail = await self._http_get(
                    f"{base_url}/organizations/{org}/apis/{proxy_name}",
                    headers=headers,
                    verify=False
                )
                assets.append(make_asset(
                    hostname=f"{proxy_name}.{org}.apigee.net",
                    ip="",
                    port=443,
                    service_type="api-proxy",
                    source="api_gateway:apigee",
                    criticality="high",
                    apigee_proxy=proxy_name,
                ))

            # Get target servers
            envs_data = await self._http_get(
                f"{base_url}/organizations/{org}/environments",
                headers=headers,
                verify=False
            )
            for env in (envs_data if isinstance(envs_data, list) else []):
                targets = await self._http_get(
                    f"{base_url}/organizations/{org}/environments/{env}/targetservers",
                    headers=headers,
                    verify=False
                )
                for ts_name in (targets if isinstance(targets, list) else []):
                    ts_detail = await self._http_get(
                        f"{base_url}/organizations/{org}/environments/{env}/targetservers/{ts_name}",
                        headers=headers,
                        verify=False
                    )
                    host = ts_detail.get("host", "")
                    port = ts_detail.get("port", 443)
                    if host:
                        assets.append(make_asset(
                            hostname=host,
                            ip="",
                            port=port,
                            service_type="api-target",
                            source="api_gateway:apigee",
                            apigee_env=env,
                            tls_enabled=ts_detail.get("isEnabled", False) and ts_detail.get("sSLInfo", {}).get("enabled", False),
                        ))
        except Exception as e:
            logger.error(f"[API-GW] Apigee error: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read API gateway export from JSON."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        for item in data.get("routes", data.get("services", data.get("apis", []))):
            host = item.get("hostname", item.get("host", item.get("upstream", "")))
            if not host:
                continue
            if domain and domain.lower() not in host.lower():
                continue
            assets.append(make_asset(
                hostname=host,
                ip=item.get("ip", ""),
                port=item.get("port", 443),
                service_type=item.get("service_type", "api"),
                source="api_gateway:file",
                criticality=item.get("criticality", "high"),
                tags=item.get("tags", []),
                tls_enabled=item.get("tls_enabled", True),
                paths=item.get("paths", []),
            ))

        return assets
