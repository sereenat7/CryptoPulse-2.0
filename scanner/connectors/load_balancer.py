"""
CryptoPulse — Load Balancer Connector
=======================================
Discovers virtual IPs, backend pools, TLS profiles, and
cipher configurations from load balancer management APIs.

Supported providers:
  - F5 BIG-IP (iControl REST)
  - HAProxy (Stats API / config parse)
  - Nginx Plus (API)
  - Citrix ADC / NetScaler (NITRO API)
  - Custom JSON export
"""

import logging
from typing import List
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.load_balancer")


class LoadBalancerConnector(BaseConnector):
    CONNECTOR_NAME = "load_balancer"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "f5":
            return await self._f5_discover(api_cfg, domain)
        elif provider == "haproxy":
            return await self._haproxy_discover(api_cfg, domain)
        elif provider == "nginx_plus":
            return await self._nginx_discover(api_cfg, domain)
        elif provider == "citrix":
            return await self._citrix_discover(api_cfg, domain)
        else:
            logger.warning(f"[LB] Unknown provider: {provider}")
            return []

    async def _f5_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        F5 BIG-IP iControl REST — focused on TLS/crypto config.
        Discovers: virtuals, pools, SSL profiles, cipher rules.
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
                # 1. Get SSL client profiles (TLS termination configs)
                ssl_resp = await client.get(
                    f"{base_url}/mgmt/tm/ltm/profile/client-ssl",
                    headers=headers
                )
                ssl_profiles = {}
                for profile in ssl_resp.json().get("items", []):
                    name = profile.get("name", "")
                    ssl_profiles[name] = {
                        "ciphers": profile.get("ciphers", ""),
                        "cipher_group": profile.get("cipherGroup", ""),
                        "cert": profile.get("cert", ""),
                        "key": profile.get("key", ""),
                        "chain": profile.get("chain", ""),
                        "options": profile.get("options", ""),
                        "tls_versions": [],
                    }
                    # Parse TLS version options
                    opts = profile.get("tmOptions", [])
                    if isinstance(opts, list):
                        for opt in opts:
                            if "no-tlsv1.0" not in str(opt).lower():
                                ssl_profiles[name]["tls_versions"].append("1.0")
                            if "no-tlsv1.1" not in str(opt).lower():
                                ssl_profiles[name]["tls_versions"].append("1.1")

                # 2. Get virtual servers with their SSL profile bindings
                vs_resp = await client.get(
                    f"{base_url}/mgmt/tm/ltm/virtual",
                    headers=headers,
                    params={"expandSubcollections": "true"}
                )
                virtuals = vs_resp.json().get("items", [])

                for vs in virtuals:
                    dest = vs.get("destination", "")
                    parts = dest.split("/")[-1]
                    ip = parts.rsplit(":", 1)[0] if ":" in parts else parts
                    port = int(parts.rsplit(":", 1)[1]) if ":" in parts and parts.rsplit(":", 1)[1].isdigit() else 443
                    name = vs.get("name", "")

                    # Find SSL profiles bound to this VS
                    profiles_ref = vs.get("profilesReference", {}).get("items", [])
                    bound_ssl = []
                    for p in profiles_ref:
                        p_name = p.get("name", "")
                        if p_name in ssl_profiles:
                            bound_ssl.append({
                                "name": p_name,
                                **ssl_profiles[p_name],
                            })

                    assets.append(make_asset(
                        hostname=name,
                        ip=ip,
                        port=port,
                        service_type="vip",
                        source="lb:f5",
                        criticality="critical" if port in [443, 8443] else "high",
                        f5_pool=vs.get("pool", ""),
                        f5_ssl_profiles=bound_ssl,
                        f5_has_tls=len(bound_ssl) > 0,
                        f5_cipher_string=bound_ssl[0]["ciphers"] if bound_ssl else "",
                        f5_partition=partition,
                    ))

                # 3. Get pool members
                pools_resp = await client.get(
                    f"{base_url}/mgmt/tm/ltm/pool",
                    headers=headers,
                    params={"expandSubcollections": "true"}
                )
                for pool in pools_resp.json().get("items", []):
                    pool_name = pool.get("name", "")
                    for member in pool.get("membersReference", {}).get("items", []):
                        m_addr = member.get("address", "")
                        m_name = member.get("name", "").split(":")[0]
                        m_port = 443
                        if ":" in member.get("name", ""):
                            p = member["name"].rsplit(":", 1)[1]
                            m_port = int(p) if p.isdigit() else 443

                        assets.append(make_asset(
                            hostname=m_name,
                            ip=m_addr,
                            port=m_port,
                            service_type="backend",
                            source="lb:f5",
                            f5_pool=pool_name,
                            f5_member_status=member.get("state", ""),
                            f5_monitor_status=member.get("monitorStatus", ""),
                        ))

        except Exception as e:
            logger.error(f"[LB] F5 error: {e}")

        logger.info(f"[LB] F5: discovered {len(assets)} assets")
        return assets

    async def _haproxy_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """HAProxy Stats/API or runtime API discovery."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        tls_verify = api_cfg.get("tls_verify", False)
        assets = []

        if not base_url:
            return []

        import httpx

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # HAProxy stats CSV endpoint
                resp = await client.get(f"{base_url}/stats;csv")
                lines = resp.text.strip().split("\n")

                if len(lines) < 2:
                    return []

                headers_line = lines[0].lstrip("# ").split(",")

                for line in lines[1:]:
                    cols = line.split(",")
                    if len(cols) < len(headers_line):
                        continue

                    row = dict(zip(headers_line, cols))
                    pxname = row.get("pxname", "")       # proxy name
                    svname = row.get("svname", "")        # server name
                    addr = row.get("addr", "")
                    status = row.get("status", "")

                    if svname in ("FRONTEND", "BACKEND"):
                        svc_type = "frontend" if svname == "FRONTEND" else "backend-pool"
                        if addr:
                            host = addr.split(":")[0]
                            port = int(addr.split(":")[1]) if ":" in addr else 443
                        else:
                            host = pxname
                            port = 443

                        assets.append(make_asset(
                            hostname=host,
                            ip=host if self._is_ip(host) else "",
                            port=port,
                            service_type=svc_type,
                            source="lb:haproxy",
                            criticality="high",
                            haproxy_proxy=pxname,
                            haproxy_status=status,
                        ))
                    elif addr and svname not in ("FRONTEND", "BACKEND"):
                        # Individual server
                        host = addr.split(":")[0]
                        port = int(addr.split(":")[1]) if ":" in addr else 443
                        assets.append(make_asset(
                            hostname=svname if not self._is_ip(svname) else host,
                            ip=host if self._is_ip(host) else "",
                            port=port,
                            service_type="backend",
                            source="lb:haproxy",
                            haproxy_proxy=pxname,
                            haproxy_status=status,
                        ))

        except Exception as e:
            logger.error(f"[LB] HAProxy error: {e}")

        return assets

    async def _nginx_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Nginx Plus API — /api/8/ endpoints."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        tls_verify = api_cfg.get("tls_verify", False)
        assets = []

        if not base_url:
            return []

        try:
            # Get upstream servers
            data = await self._http_get(f"{base_url}/api/8/http/upstreams", verify=tls_verify)
            for upstream_name, upstream in (data.items() if isinstance(data, dict) else []):
                for peer in upstream.get("peers", []):
                    server = peer.get("server", "")
                    host = server.split(":")[0] if server else ""
                    port = int(server.split(":")[1]) if ":" in server else 443
                    if host:
                        assets.append(make_asset(
                            hostname=host,
                            ip=host if self._is_ip(host) else "",
                            port=port,
                            service_type="backend",
                            source="lb:nginx",
                            nginx_upstream=upstream_name,
                            nginx_state=peer.get("state", ""),
                            nginx_health=peer.get("health_checks", {}).get("last_passed", None),
                        ))

            # Get server zones (frontends)
            zones = await self._http_get(f"{base_url}/api/8/http/server_zones", verify=tls_verify)
            for zone_name, zone_data in (zones.items() if isinstance(zones, dict) else []):
                assets.append(make_asset(
                    hostname=zone_name,
                    ip="",
                    port=443,
                    service_type="frontend",
                    source="lb:nginx",
                    criticality="high",
                    nginx_responses=zone_data.get("responses", {}),
                    nginx_ssl_handshakes=zone_data.get("ssl", {}).get("handshakes", 0),
                ))

        except Exception as e:
            logger.error(f"[LB] Nginx error: {e}")

        return assets

    async def _citrix_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Citrix ADC (NetScaler) NITRO API."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        import httpx

        headers = {
            "X-NITRO-USER": username,
            "X-NITRO-PASS": password,
            "Content-Type": "application/json",
        }

        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # Get load balancing virtual servers
                resp = await client.get(
                    f"{base_url}/nitro/v1/config/lbvserver",
                    headers=headers
                )
                for vs in resp.json().get("lbvserver", []):
                    ip = vs.get("ipv46", "")
                    port = int(vs.get("port", 443))
                    name = vs.get("name", "")

                    assets.append(make_asset(
                        hostname=name,
                        ip=ip,
                        port=port,
                        service_type="vip",
                        source="lb:citrix",
                        criticality="high",
                        citrix_type=vs.get("servicetype", ""),
                        citrix_state=vs.get("curstate", ""),
                    ))

                # Get SSL virtual servers
                ssl_resp = await client.get(
                    f"{base_url}/nitro/v1/config/sslvserver",
                    headers=headers
                )
                for ssl_vs in ssl_resp.json().get("sslvserver", []):
                    vs_name = ssl_vs.get("vservername", "")
                    # Get cipher bindings
                    cipher_resp = await client.get(
                        f"{base_url}/nitro/v1/config/sslvserver_sslciphersuite_binding/{vs_name}",
                        headers=headers
                    )
                    ciphers = [
                        c.get("ciphername", "")
                        for c in cipher_resp.json().get("sslvserver_sslciphersuite_binding", [])
                    ]

                    # Update existing asset with cipher info
                    for asset in assets:
                        if asset.get("metadata", {}).get("hostname") == vs_name or asset.get("hostname") == vs_name:
                            asset["metadata"]["citrix_ciphers"] = ciphers
                            asset["metadata"]["citrix_tls_protocols"] = ssl_vs.get("tls1", "") + "," + ssl_vs.get("tls11", "") + "," + ssl_vs.get("tls12", "") + "," + ssl_vs.get("tls13", "")

        except Exception as e:
            logger.error(f"[LB] Citrix error: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read LB export from JSON."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        for item in data.get("virtual_servers", data.get("vips", data.get("servers", []))):
            host = item.get("hostname", item.get("name", item.get("vip", "")))
            if not host:
                continue
            if domain and domain.lower() not in host.lower():
                continue

            assets.append(make_asset(
                hostname=host,
                ip=item.get("ip", item.get("address", "")),
                port=item.get("port", 443),
                service_type=item.get("service_type", "vip"),
                source="lb:file",
                criticality=item.get("criticality", "high"),
                tags=item.get("tags", []),
                tls_profile=item.get("tls_profile", ""),
                cipher_string=item.get("cipher_string", ""),
                pool_members=item.get("pool_members", []),
            ))

            # Also add pool members as separate assets
            for member in item.get("pool_members", []):
                m_host = member.get("hostname", member.get("address", ""))
                if m_host:
                    assets.append(make_asset(
                        hostname=m_host,
                        ip=member.get("ip", member.get("address", "")),
                        port=member.get("port", 443),
                        service_type="backend",
                        source="lb:file",
                    ))

        return assets

    @staticmethod
    def _is_ip(s: str) -> bool:
        """Check if string is an IP address."""
        import ipaddress
        try:
            ipaddress.ip_address(s)
            return True
        except ValueError:
            return False
