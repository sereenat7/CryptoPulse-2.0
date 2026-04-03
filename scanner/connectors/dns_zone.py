"""
CryptoPulse — DNS Zone Transfer Connector
==========================================
Pulls DNS records from internal DNS servers via zone transfer (AXFR)
or reads from exported zone files / Infoblox API.

Discovers: all hostnames, A/AAAA/CNAME/MX/SRV/TXT records
for internal banking domains.
"""

import logging
from typing import List, Dict
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.dns_zone")


class DNSZoneConnector(BaseConnector):
    CONNECTOR_NAME = "dns"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        """Perform DNS zone transfer (AXFR) from internal nameservers."""
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "infoblox":
            return await self._infoblox_discover(api_cfg, domain)
        else:
            return await self._zone_transfer(api_cfg, domain)

    async def _zone_transfer(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Perform AXFR zone transfers from internal DNS servers.
        Uses dnspython for zone transfer operations.
        """
        try:
            import dns.zone
            import dns.query
            import dns.rdatatype
            import dns.tsigkeyring
            import dns.name
        except ImportError:
            logger.error("[DNS] dnspython not installed")
            return []

        nameservers = api_cfg.get("nameservers", [])
        zones = api_cfg.get("zones", [])
        tsig_name = api_cfg.get("tsig_key_name", "")
        tsig_secret = api_cfg.get("tsig_key_secret", "")
        tsig_algo = api_cfg.get("tsig_algorithm", "hmac-sha256")
        timeout = api_cfg.get("timeout", 30)

        # If domain specified, add to zones
        if domain and domain not in zones:
            zones.append(domain)

        # Set up TSIG if configured
        keyring = None
        if tsig_name and tsig_secret:
            try:
                keyring = dns.tsigkeyring.from_text({tsig_name: tsig_secret})
            except Exception as e:
                logger.warning(f"[DNS] TSIG key error: {e}")

        assets = []
        discovered_hosts = set()

        for zone_name in zones:
            for ns in nameservers:
                try:
                    logger.info(f"[DNS] Zone transfer: {zone_name} from {ns}")

                    xfr_args = {
                        "where": ns,
                        "zone": zone_name,
                        "timeout": timeout,
                        "relativize": False,
                    }
                    if keyring:
                        xfr_args["keyring"] = keyring
                        xfr_args["keyalgorithm"] = tsig_algo

                    zone = dns.zone.from_xfr(dns.query.xfr(**xfr_args))

                    # Process all records
                    for name, node in zone.nodes.items():
                        fqdn = str(name)
                        if fqdn.endswith("."):
                            fqdn = fqdn[:-1]

                        for rdataset in node.rdatasets:
                            for rdata in rdataset:
                                record_type = dns.rdatatype.to_text(rdataset.rdtype)

                                if record_type == "A":
                                    ip = str(rdata)
                                    key = f"{fqdn}:{ip}"
                                    if key not in discovered_hosts:
                                        discovered_hosts.add(key)
                                        # Classify service type from hostname
                                        svc = self._classify_hostname(fqdn)
                                        assets.append(make_asset(
                                            hostname=fqdn,
                                            ip=ip,
                                            port=443,
                                            service_type=svc,
                                            source="dns:axfr",
                                            criticality=self._classify_criticality(fqdn),
                                            dns_zone=zone_name,
                                            record_type="A",
                                        ))

                                elif record_type == "AAAA":
                                    ip = str(rdata)
                                    key = f"{fqdn}:{ip}"
                                    if key not in discovered_hosts:
                                        discovered_hosts.add(key)
                                        assets.append(make_asset(
                                            hostname=fqdn,
                                            ip=ip,
                                            port=443,
                                            service_type=self._classify_hostname(fqdn),
                                            source="dns:axfr",
                                            criticality=self._classify_criticality(fqdn),
                                            dns_zone=zone_name,
                                            record_type="AAAA",
                                        ))

                                elif record_type == "CNAME":
                                    target = str(rdata.target).rstrip(".")
                                    if fqdn not in discovered_hosts:
                                        discovered_hosts.add(fqdn)
                                        assets.append(make_asset(
                                            hostname=fqdn,
                                            ip="",
                                            port=443,
                                            service_type=self._classify_hostname(fqdn),
                                            source="dns:axfr",
                                            cname_target=target,
                                            record_type="CNAME",
                                        ))

                                elif record_type == "MX":
                                    mx_host = str(rdata.exchange).rstrip(".")
                                    if mx_host not in discovered_hosts:
                                        discovered_hosts.add(mx_host)
                                        assets.append(make_asset(
                                            hostname=mx_host,
                                            ip="",
                                            port=25,
                                            service_type="mail",
                                            source="dns:axfr",
                                            criticality="high",
                                            mx_priority=rdata.preference,
                                            record_type="MX",
                                        ))

                                elif record_type == "SRV":
                                    srv_host = str(rdata.target).rstrip(".")
                                    srv_port = rdata.port
                                    if f"{srv_host}:{srv_port}" not in discovered_hosts:
                                        discovered_hosts.add(f"{srv_host}:{srv_port}")
                                        assets.append(make_asset(
                                            hostname=srv_host,
                                            ip="",
                                            port=srv_port,
                                            service_type="service",
                                            source="dns:axfr",
                                            srv_name=fqdn,
                                            record_type="SRV",
                                        ))

                    logger.info(f"[DNS] Zone {zone_name}: {len(discovered_hosts)} records")
                    break  # Success — skip remaining nameservers for this zone

                except Exception as e:
                    logger.warning(f"[DNS] AXFR {zone_name}@{ns} failed: {e}")
                    continue

        return assets

    async def _infoblox_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Infoblox WAPI integration for DNS record discovery."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")
        zones = api_cfg.get("zones", [])

        if not base_url:
            return []

        import httpx
        import base64

        auth = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers = {"Authorization": f"Basic {auth}"}

        assets = []
        for zone_name in zones:
            if domain and domain not in zone_name:
                continue
            try:
                async with httpx.AsyncClient(verify=False, timeout=self.timeout) as client:
                    # Get A records
                    resp = await client.get(
                        f"{base_url}/wapi/v2.12/record:a",
                        headers=headers,
                        params={"zone": zone_name, "_max_results": 5000,
                                "_return_fields": "name,ipv4addr,zone,comment"}
                    )
                    for rec in resp.json():
                        hostname = rec.get("name", "")
                        ip = rec.get("ipv4addr", "")
                        if hostname:
                            assets.append(make_asset(
                                hostname=hostname,
                                ip=ip,
                                port=443,
                                service_type=self._classify_hostname(hostname),
                                source="dns:infoblox",
                                dns_zone=zone_name,
                            ))
            except Exception as e:
                logger.error(f"[DNS] Infoblox error for {zone_name}: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read DNS records from exported JSON file."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        records = data.get("records", data.get("dns_records", []))

        # Support domain -> subdomain list format (existing format)
        domains_map = data.get("domains", {})
        if domains_map:
            for zone_domain, subdomains in domains_map.items():
                if domain and domain.lower() not in zone_domain.lower():
                    continue
                for sub in subdomains:
                    assets.append(make_asset(
                        hostname=sub,
                        ip="",
                        port=443,
                        service_type=self._classify_hostname(sub),
                        source="dns:file",
                        dns_zone=zone_domain,
                    ))
            return assets

        # Standard records format
        for rec in records:
            hostname = rec.get("hostname", rec.get("name", ""))
            if not hostname:
                continue
            if domain and domain.lower() not in hostname.lower():
                continue
            assets.append(make_asset(
                hostname=hostname,
                ip=rec.get("ip", rec.get("ipv4addr", "")),
                port=rec.get("port", 443),
                service_type=rec.get("service_type", self._classify_hostname(hostname)),
                source="dns:file",
                dns_zone=rec.get("zone", ""),
                record_type=rec.get("type", "A"),
            ))

        return assets

    @staticmethod
    def _classify_hostname(hostname: str) -> str:
        """Infer service type from hostname patterns."""
        h = hostname.lower()
        patterns = {
            "api": "api",
            "gateway": "api-gateway",
            "gw": "api-gateway",
            "web": "web",
            "www": "web",
            "portal": "web",
            "mail": "mail",
            "smtp": "mail",
            "mx": "mail",
            "vpn": "vpn",
            "ssl-vpn": "vpn",
            "globalprotect": "vpn",
            "lb": "load-balancer",
            "vip": "load-balancer",
            "f5": "load-balancer",
            "fw": "firewall",
            "palo": "firewall",
            "forti": "firewall",
            "db": "database",
            "sql": "database",
            "oracle": "database",
            "k8s": "kubernetes",
            "kube": "kubernetes",
            "ingress": "kubernetes",
            "nfs": "storage",
            "nas": "storage",
            "ca": "pki",
            "cert": "pki",
            "vault": "pki",
            "dns": "dns",
            "ns": "dns",
            "ldap": "directory",
            "ad": "directory",
            "upi": "payment",
            "neft": "payment",
            "rtgs": "payment",
            "swift": "payment",
            "imps": "payment",
        }
        for pattern, svc_type in patterns.items():
            if pattern in h.split(".")[0]:
                return svc_type
        return "server"

    @staticmethod
    def _classify_criticality(hostname: str) -> str:
        """Infer criticality from hostname."""
        h = hostname.lower()
        critical_patterns = ["api", "gateway", "payment", "upi", "swift", "rtgs", "core", "auth"]
        high_patterns = ["web", "portal", "mail", "vpn", "lb", "proxy"]
        for p in critical_patterns:
            if p in h:
                return "critical"
        for p in high_patterns:
            if p in h:
                return "high"
        return "medium"
