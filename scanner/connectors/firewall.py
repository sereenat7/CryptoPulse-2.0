"""
CryptoPulse — Firewall Connector
==================================
Discovers network topology, exposed services, VPN tunnels,
and TLS inspection policies from firewall management APIs.

Supported providers:
  - Palo Alto (PAN-OS XML API / Panorama)
  - Fortinet FortiGate (REST API)
  - Cisco ASA (REST API)
  - Check Point (Web API / SmartConsole)
  - Custom JSON export
"""

import logging
from typing import List
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.firewall")


class FirewallConnector(BaseConnector):
    CONNECTOR_NAME = "firewall"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "paloalto":
            return await self._paloalto_discover(api_cfg, domain)
        elif provider == "fortinet":
            return await self._fortinet_discover(api_cfg, domain)
        elif provider == "cisco_asa":
            return await self._cisco_discover(api_cfg, domain)
        elif provider == "checkpoint":
            return await self._checkpoint_discover(api_cfg, domain)
        else:
            logger.warning(f"[FW] Unknown provider: {provider}")
            return []

    async def _paloalto_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Palo Alto PAN-OS XML API / Panorama.
        Discovers: NAT rules (exposed services), VPN tunnels (IKE/IPSec),
        SSL decryption profiles, security policies with crypto settings.
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        api_key = api_cfg.get("api_key", "")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url or not api_key:
            return []

        import httpx

        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:

                # 1. Get NAT rules — reveals publicly exposed services
                nat_resp = await client.get(
                    f"{base_url}/api/",
                    params={
                        "type": "config",
                        "action": "get",
                        "xpath": "/config/devices/entry/vsys/entry/rulebase/nat/rules",
                        "key": api_key,
                    }
                )
                nat_xml = nat_resp.text

                # Parse NAT rules from XML
                nat_entries = self._parse_panos_entries(nat_xml, "entry")
                for entry in nat_entries:
                    name = entry.get("name", "")
                    dst_addr = entry.get("destination-translation", {}).get("translated-address", "")
                    dst_port = entry.get("destination-translation", {}).get("translated-port", "443")

                    if dst_addr:
                        assets.append(make_asset(
                            hostname=name,
                            ip=dst_addr,
                            port=int(dst_port) if str(dst_port).isdigit() else 443,
                            service_type="nat-exposed",
                            source="firewall:paloalto",
                            criticality="high",
                            fw_rule_name=name,
                            fw_direction="inbound",
                            tags=["internet-facing", "nat"],
                        ))

                # 2. Get IKE gateways — VPN crypto config
                ike_resp = await client.get(
                    f"{base_url}/api/",
                    params={
                        "type": "config",
                        "action": "get",
                        "xpath": "/config/devices/entry/network/ike/gateway",
                        "key": api_key,
                    }
                )
                ike_entries = self._parse_panos_entries(ike_resp.text, "entry")
                for entry in ike_entries:
                    name = entry.get("name", "")
                    peer_addr = entry.get("peer-address", {}).get("ip", "")
                    local_addr = entry.get("local-address", {}).get("ip", "")

                    # Extract IKE crypto profile
                    ike_profile = entry.get("authentication", {}).get("pre-shared-key", {})
                    ike_version = entry.get("protocol", {}).get("ikev2", "ikev1")

                    if peer_addr or local_addr:
                        assets.append(make_asset(
                            hostname=f"ike-{name}",
                            ip=peer_addr or local_addr,
                            port=500,
                            service_type="vpn-ike",
                            source="firewall:paloalto",
                            criticality="critical",
                            fw_ike_version=ike_version,
                            fw_ike_gateway=name,
                            tags=["vpn", "ike"],
                        ))

                # 3. Get IPSec tunnels
                ipsec_resp = await client.get(
                    f"{base_url}/api/",
                    params={
                        "type": "config",
                        "action": "get",
                        "xpath": "/config/devices/entry/network/tunnel/ipsec",
                        "key": api_key,
                    }
                )
                ipsec_entries = self._parse_panos_entries(ipsec_resp.text, "entry")
                for entry in ipsec_entries:
                    name = entry.get("name", "")
                    tunnel_if = entry.get("tunnel-interface", "")
                    ipsec_profile = entry.get("auto-key", {}).get("ipsec-crypto-profile", "")

                    assets.append(make_asset(
                        hostname=f"ipsec-{name}",
                        ip="",
                        port=4500,
                        service_type="vpn-ipsec",
                        source="firewall:paloalto",
                        criticality="critical",
                        fw_tunnel_interface=tunnel_if,
                        fw_ipsec_profile=ipsec_profile,
                        tags=["vpn", "ipsec"],
                    ))

                # 4. Get SSL decryption policies
                decrypt_resp = await client.get(
                    f"{base_url}/api/",
                    params={
                        "type": "config",
                        "action": "get",
                        "xpath": "/config/devices/entry/vsys/entry/rulebase/decryption/rules",
                        "key": api_key,
                    }
                )
                decrypt_entries = self._parse_panos_entries(decrypt_resp.text, "entry")
                for entry in decrypt_entries:
                    name = entry.get("name", "")
                    action = entry.get("action", "no-decrypt")
                    profile = entry.get("type", {}).get("ssl-forward-proxy", {}).get("decryption-profile", "")

                    if action != "no-decrypt":
                        assets.append(make_asset(
                            hostname=f"ssl-decrypt-{name}",
                            ip="",
                            port=443,
                            service_type="ssl-inspection",
                            source="firewall:paloalto",
                            criticality="high",
                            fw_decrypt_action=action,
                            fw_decrypt_profile=profile,
                            tags=["tls-inspection"],
                        ))

        except Exception as e:
            logger.error(f"[FW] Palo Alto error: {e}")

        logger.info(f"[FW] Palo Alto: discovered {len(assets)} assets")
        return assets

    async def _fortinet_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Fortinet FortiGate REST API."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        api_key = api_cfg.get("api_key", "")
        vdom = api_cfg.get("vdom", "root")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        import httpx
        headers = {"Authorization": f"Bearer {api_key}"}
        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # 1. VIP (Virtual IPs — exposed services)
                vip_resp = await client.get(
                    f"{base_url}/api/v2/cmdb/firewall/vip",
                    headers=headers,
                    params={"vdom": vdom}
                )
                for vip in vip_resp.json().get("results", []):
                    ext_ip = vip.get("extip", "")
                    mapped_ip = vip.get("mappedip", [{}])[0].get("range", "") if vip.get("mappedip") else ""
                    ext_port = vip.get("extport", "443")
                    mapped_port = vip.get("mappedport", ext_port)

                    if ext_ip:
                        assets.append(make_asset(
                            hostname=vip.get("name", ext_ip),
                            ip=ext_ip,
                            port=int(str(ext_port).split("-")[0]) if ext_port else 443,
                            service_type="vip",
                            source="firewall:fortinet",
                            criticality="high",
                            fw_mapped_ip=mapped_ip,
                            fw_mapped_port=mapped_port,
                            tags=["internet-facing"],
                        ))

                # 2. IPSec VPN tunnels
                vpn_resp = await client.get(
                    f"{base_url}/api/v2/cmdb/vpn.ipsec/phase1-interface",
                    headers=headers,
                    params={"vdom": vdom}
                )
                for tunnel in vpn_resp.json().get("results", []):
                    remote_gw = tunnel.get("remote-gw", "")
                    name = tunnel.get("name", "")
                    ike_version = tunnel.get("ike-version", "1")
                    proposal = tunnel.get("proposal", "")

                    if remote_gw:
                        assets.append(make_asset(
                            hostname=f"vpn-{name}",
                            ip=remote_gw,
                            port=500,
                            service_type="vpn-ike",
                            source="firewall:fortinet",
                            criticality="critical",
                            fw_ike_version=f"ikev{ike_version}",
                            fw_proposal=proposal,
                            fw_dh_group=tunnel.get("dhgrp", ""),
                            tags=["vpn"],
                        ))

                # 3. SSL inspection profiles
                ssl_resp = await client.get(
                    f"{base_url}/api/v2/cmdb/firewall/ssl-ssh-profile",
                    headers=headers,
                    params={"vdom": vdom}
                )
                for profile in ssl_resp.json().get("results", []):
                    name = profile.get("name", "")
                    ssl_conf = profile.get("ssl", {})
                    if ssl_conf.get("inspect-all", "") != "disable":
                        assets.append(make_asset(
                            hostname=f"ssl-profile-{name}",
                            ip="",
                            port=443,
                            service_type="ssl-inspection",
                            source="firewall:fortinet",
                            fw_min_tls=ssl_conf.get("min-allowed-ssl-version", ""),
                            fw_untrusted_action=ssl_conf.get("untrusted-caname", ""),
                            tags=["tls-inspection"],
                        ))

        except Exception as e:
            logger.error(f"[FW] Fortinet error: {e}")

        return assets

    async def _cisco_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Cisco ASA REST API."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        username = api_cfg.get("username", "")
        password = api_cfg.get("password", "")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        import httpx
        import base64

        auth = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers = {"Authorization": f"Basic {auth}", "User-Agent": "ASDM"}
        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # Get NAT rules
                nat_resp = await client.get(f"{base_url}/api/nat/auto", headers=headers)
                for rule in nat_resp.json().get("items", []):
                    mapped = rule.get("translatedAddress", {}).get("value", "")
                    if mapped:
                        assets.append(make_asset(
                            hostname=rule.get("objectId", mapped),
                            ip=mapped,
                            port=443,
                            service_type="nat-exposed",
                            source="firewall:cisco_asa",
                            criticality="high",
                            tags=["internet-facing"],
                        ))

                # Get VPN site-to-site tunnels
                vpn_resp = await client.get(f"{base_url}/api/vpn/site-to-site", headers=headers)
                for tunnel in vpn_resp.json().get("items", []):
                    peer = tunnel.get("peerAddress", "")
                    if peer:
                        assets.append(make_asset(
                            hostname=f"vpn-{tunnel.get('objectId', peer)}",
                            ip=peer,
                            port=500,
                            service_type="vpn-ike",
                            source="firewall:cisco_asa",
                            criticality="critical",
                            tags=["vpn"],
                        ))

        except Exception as e:
            logger.error(f"[FW] Cisco ASA error: {e}")

        return assets

    async def _checkpoint_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Check Point Management API (Web API)."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        api_key = api_cfg.get("api_key", "")

        if not base_url:
            return []

        headers = {"X-chkp-sid": api_key, "Content-Type": "application/json"}
        assets = []

        try:
            # Get network objects (hosts)
            data = await self._http_post(
                f"{base_url}/web_api/show-hosts",
                data={"limit": 500, "offset": 0},
                headers=headers,
                verify=False
            )
            for host in data.get("objects", []):
                ip = host.get("ipv4-address", "")
                name = host.get("name", "")
                if ip:
                    assets.append(make_asset(
                        hostname=name or ip,
                        ip=ip,
                        port=443,
                        service_type="host",
                        source="firewall:checkpoint",
                    ))

            # Get VPN communities
            vpn_data = await self._http_post(
                f"{base_url}/web_api/show-vpn-communities-star",
                data={"limit": 100},
                headers=headers,
                verify=False
            )
            for comm in vpn_data.get("objects", []):
                assets.append(make_asset(
                    hostname=f"vpn-{comm.get('name', '')}",
                    ip="",
                    port=500,
                    service_type="vpn-community",
                    source="firewall:checkpoint",
                    criticality="critical",
                    tags=["vpn"],
                ))

        except Exception as e:
            logger.error(f"[FW] Check Point error: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read firewall export from JSON."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        for item in data.get("rules", data.get("nat_rules", data.get("assets", []))):
            host = item.get("hostname", item.get("destination", item.get("mapped_ip", "")))
            if not host:
                continue
            if domain and domain.lower() not in host.lower():
                continue
            assets.append(make_asset(
                hostname=host,
                ip=item.get("ip", item.get("translated_ip", "")),
                port=item.get("port", 443),
                service_type=item.get("service_type", "nat-exposed"),
                source="firewall:file",
                criticality=item.get("criticality", "high"),
                tags=item.get("tags", []),
            ))

        return assets

    @staticmethod
    def _parse_panos_entries(xml_text: str, tag: str = "entry") -> list:
        """Simple XML entry parser for PAN-OS API responses."""
        entries = []
        try:
            import xml.etree.ElementTree as ET
            root = ET.fromstring(xml_text)
            for entry_el in root.iter(tag):
                entry = {"name": entry_el.get("name", "")}
                for child in entry_el:
                    if len(child) == 0:
                        entry[child.tag] = child.text or ""
                    else:
                        sub = {}
                        for subchild in child:
                            sub[subchild.tag] = subchild.text or ""
                        entry[child.tag] = sub
                entries.append(entry)
        except Exception:
            pass
        return entries
