"""
CryptoPulse — SIEM Connector
==============================
Pulls crypto-relevant security events from SIEM platforms.
Discovers: TLS errors, certificate events, deprecated cipher usage,
VPN tunnel failures, and crypto-related alerts.

Supported providers:
  - Splunk (REST API / saved searches)
  - Elastic / OpenSearch (search API)
  - IBM QRadar (Ariel API)
  - Microsoft Sentinel (Log Analytics API)
  - Custom JSON export
"""

import logging
from typing import List, Dict, Any
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.siem")


class SIEMConnector(BaseConnector):
    CONNECTOR_NAME = "siem"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "splunk":
            return await self._splunk_discover(api_cfg, domain)
        elif provider == "elastic":
            return await self._elastic_discover(api_cfg, domain)
        elif provider == "qradar":
            return await self._qradar_discover(api_cfg, domain)
        elif provider == "sentinel":
            return await self._sentinel_discover(api_cfg, domain)
        else:
            logger.warning(f"[SIEM] Unknown provider: {provider}")
            return []

    async def _splunk_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Splunk REST API — run search for crypto-relevant events.
        Discovers hosts with TLS issues, cert failures, deprecated ciphers.
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        token = api_cfg.get("token", "")
        search_query = api_cfg.get("search_query", "")
        max_results = api_cfg.get("max_results", 5000)
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url or not token:
            return []

        import httpx

        headers = {"Authorization": f"Bearer {token}"}

        # Default crypto-focused search if none provided
        if not search_query:
            search_query = (
                'search index=* (sourcetype=tls_audit OR sourcetype=certificate_events '
                'OR sourcetype=vpn OR sourcetype=firewall) '
                '("TLS" OR "SSL" OR "certificate" OR "cipher" OR "handshake" OR "IKE") '
                '| stats count by src_ip, dest_ip, dest_port, tls_version, cipher_suite, '
                'cert_subject, cert_issuer, cert_expiry, action '
                '| sort -count '
                f'| head {max_results}'
            )

        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=60) as client:
                # 1. Create search job
                job_resp = await client.post(
                    f"{base_url}/services/search/jobs",
                    headers=headers,
                    data={
                        "search": search_query,
                        "output_mode": "json",
                        "exec_mode": "oneshot",
                        "count": max_results,
                    }
                )

                if job_resp.status_code == 200:
                    results = job_resp.json().get("results", [])
                else:
                    # Try oneshot endpoint
                    job_resp = await client.post(
                        f"{base_url}/services/search/jobs/export",
                        headers=headers,
                        data={
                            "search": search_query,
                            "output_mode": "json",
                            "count": max_results,
                        }
                    )
                    # Parse NDJSON
                    results = []
                    for line in job_resp.text.strip().split("\n"):
                        if line.strip():
                            try:
                                import json
                                obj = json.loads(line)
                                if "result" in obj:
                                    results.append(obj["result"])
                            except Exception:
                                continue

                # 2. Process results into assets
                seen_hosts = set()
                for event in results:
                    dest_ip = event.get("dest_ip", event.get("dest", ""))
                    dest_port = event.get("dest_port", "443")
                    src_ip = event.get("src_ip", event.get("src", ""))
                    tls_version = event.get("tls_version", "")
                    cipher = event.get("cipher_suite", event.get("cipher", ""))
                    cert_subject = event.get("cert_subject", "")
                    cert_expiry = event.get("cert_expiry", "")
                    action = event.get("action", "")
                    count = int(event.get("count", 1))

                    host = dest_ip or src_ip
                    if not host:
                        continue

                    # Filter by domain
                    if domain and domain.lower() not in (host + cert_subject).lower():
                        continue

                    host_key = f"{host}:{dest_port}"
                    if host_key in seen_hosts:
                        continue
                    seen_hosts.add(host_key)

                    # Determine criticality from SIEM event data
                    criticality = "medium"
                    siem_tags = ["siem-event"]
                    if tls_version in ("TLSv1", "TLSv1.0", "SSLv3", "TLSv1.1"):
                        criticality = "critical"
                        siem_tags.append("deprecated-tls")
                    if "RC4" in cipher or "DES" in cipher or "NULL" in cipher or "EXPORT" in cipher:
                        criticality = "critical"
                        siem_tags.append("weak-cipher")
                    if action in ("blocked", "failed", "error"):
                        siem_tags.append("tls-failure")

                    assets.append(make_asset(
                        hostname=host,
                        ip=dest_ip,
                        port=int(dest_port) if str(dest_port).isdigit() else 443,
                        service_type="siem-observed",
                        source="siem:splunk",
                        criticality=criticality,
                        siem_tls_version=tls_version,
                        siem_cipher=cipher,
                        siem_cert_subject=cert_subject,
                        siem_cert_expiry=cert_expiry,
                        siem_event_count=count,
                        siem_action=action,
                        tags=siem_tags,
                    ))

        except Exception as e:
            logger.error(f"[SIEM] Splunk error: {e}")

        logger.info(f"[SIEM] Splunk: discovered {len(assets)} assets from events")
        return assets

    async def _elastic_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Elasticsearch / OpenSearch — search for crypto events."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        token = api_cfg.get("token", "")
        index_pattern = api_cfg.get("index_pattern", "security-*")
        max_results = api_cfg.get("max_results", 5000)
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"ApiKey {token}"

        # Elasticsearch aggregation query for crypto events
        query = {
            "size": 0,
            "query": {
                "bool": {
                    "should": [
                        {"match": {"event.category": "network"}},
                        {"match": {"tls.version": "*"}},
                        {"exists": {"field": "tls.cipher"}},
                        {"exists": {"field": "x509.subject.common_name"}},
                    ],
                    "minimum_should_match": 1,
                    "filter": [
                        {"range": {"@timestamp": {"gte": "now-7d"}}}
                    ]
                }
            },
            "aggs": {
                "by_dest": {
                    "composite": {
                        "size": max_results,
                        "sources": [
                            {"dest_ip": {"terms": {"field": "destination.ip"}}},
                            {"dest_port": {"terms": {"field": "destination.port"}}},
                        ]
                    },
                    "aggs": {
                        "tls_versions": {"terms": {"field": "tls.version", "size": 5}},
                        "ciphers": {"terms": {"field": "tls.cipher", "size": 10}},
                        "cert_subjects": {"terms": {"field": "x509.subject.common_name", "size": 3}},
                    }
                }
            }
        }

        assets = []

        try:
            data = await self._http_post(
                f"{base_url}/{index_pattern}/_search",
                data=query,
                headers=headers,
                verify=tls_verify
            )

            buckets = data.get("aggregations", {}).get("by_dest", {}).get("buckets", [])
            for bucket in buckets:
                dest_ip = bucket.get("key", {}).get("dest_ip", "")
                dest_port = bucket.get("key", {}).get("dest_port", 443)
                doc_count = bucket.get("doc_count", 0)

                tls_versions = [b["key"] for b in bucket.get("tls_versions", {}).get("buckets", [])]
                ciphers = [b["key"] for b in bucket.get("ciphers", {}).get("buckets", [])]
                subjects = [b["key"] for b in bucket.get("cert_subjects", {}).get("buckets", [])]

                hostname = subjects[0] if subjects else dest_ip

                if domain and domain.lower() not in (hostname + dest_ip).lower():
                    continue

                # Check for weak crypto
                criticality = "medium"
                tags = ["siem-event"]
                weak_tls = {"TLSv1", "TLSv1.0", "SSLv3", "TLSv1.1", "TLS 1.0", "TLS 1.1"}
                if set(tls_versions) & weak_tls:
                    criticality = "critical"
                    tags.append("deprecated-tls")

                assets.append(make_asset(
                    hostname=hostname,
                    ip=dest_ip,
                    port=int(dest_port),
                    service_type="siem-observed",
                    source="siem:elastic",
                    criticality=criticality,
                    siem_tls_versions=tls_versions,
                    siem_ciphers=ciphers,
                    siem_event_count=doc_count,
                    tags=tags,
                ))

        except Exception as e:
            logger.error(f"[SIEM] Elastic error: {e}")

        return assets

    async def _qradar_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """IBM QRadar Ariel Query Language (AQL)."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        token = api_cfg.get("token", "")
        max_results = api_cfg.get("max_results", 5000)
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url or not token:
            return []

        headers = {"SEC": token, "Accept": "application/json"}

        # AQL query for crypto events
        aql = (
            "SELECT destinationip, destinationport, "
            "UNIQUEVALUECOUNT(category) as event_count, "
            "FIRST(logsourcename) as source "
            "FROM events "
            "WHERE category IN (7050, 7051, 7052, 7053, 7060) "
            "GROUP BY destinationip, destinationport "
            f"LAST 7 DAYS LIMIT {max_results}"
        )

        offense_query = api_cfg.get("offense_query", "")
        if offense_query:
            aql = offense_query

        assets = []

        try:
            # Create AQL search
            search_data = await self._http_post(
                f"{base_url}/api/ariel/searches",
                data={"query_expression": aql},
                headers=headers,
                verify=tls_verify
            )
            search_id = search_data.get("search_id", "")

            if not search_id:
                return []

            # Poll for results (simplified — in production use async polling)
            import asyncio
            for _ in range(30):
                status = await self._http_get(
                    f"{base_url}/api/ariel/searches/{search_id}",
                    headers=headers,
                    verify=tls_verify
                )
                if status.get("status") == "COMPLETED":
                    break
                await asyncio.sleep(2)

            # Get results
            results = await self._http_get(
                f"{base_url}/api/ariel/searches/{search_id}/results",
                headers=headers,
                verify=tls_verify
            )

            for event in results.get("events", results.get("flows", [])):
                dest_ip = event.get("destinationip", "")
                dest_port = event.get("destinationport", 443)
                if dest_ip:
                    assets.append(make_asset(
                        hostname=dest_ip,
                        ip=dest_ip,
                        port=int(dest_port),
                        service_type="siem-observed",
                        source="siem:qradar",
                        criticality="high",
                        siem_event_count=event.get("event_count", 1),
                        tags=["siem-event"],
                    ))

        except Exception as e:
            logger.error(f"[SIEM] QRadar error: {e}")

        return assets

    async def _sentinel_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Microsoft Sentinel — Log Analytics API (KQL)."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        workspace_id = api_cfg.get("workspace_id", "")
        token = api_cfg.get("token", "")
        tls_verify = api_cfg.get("tls_verify", True)

        if not workspace_id or not token:
            return []

        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        assets = []

        kql = (
            "SecurityEvent "
            "| where TimeGenerated > ago(7d) "
            "| where EventID in (4625, 5061, 5058) "
            "| summarize count() by TargetIP=tostring(DestinationIP), TargetPort=tostring(DestinationPort) "
            "| top 500 by count_"
        )

        try:
            url = f"https://api.loganalytics.io/v1/workspaces/{workspace_id}/query"
            if base_url:
                url = f"{base_url}/v1/workspaces/{workspace_id}/query"

            data = await self._http_post(
                url,
                data={"query": kql},
                headers=headers,
                verify=tls_verify
            )

            tables = data.get("tables", [])
            if tables:
                columns = [c["name"] for c in tables[0].get("columns", [])]
                for row in tables[0].get("rows", []):
                    record = dict(zip(columns, row))
                    ip = record.get("TargetIP", "")
                    port = record.get("TargetPort", "443")
                    if ip:
                        assets.append(make_asset(
                            hostname=ip,
                            ip=ip,
                            port=int(port) if str(port).isdigit() else 443,
                            service_type="siem-observed",
                            source="siem:sentinel",
                            siem_event_count=record.get("count_", 1),
                            tags=["siem-event"],
                        ))

        except Exception as e:
            logger.error(f"[SIEM] Sentinel error: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read SIEM events export from JSON."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        events = data.get("events", data.get("results", data.get("records", [])))

        seen = set()
        for event in events:
            host = event.get("dest_ip", event.get("destination", event.get("hostname", "")))
            port = event.get("dest_port", event.get("port", 443))
            if not host:
                continue
            if domain and domain.lower() not in host.lower():
                continue

            key = f"{host}:{port}"
            if key in seen:
                continue
            seen.add(key)

            assets.append(make_asset(
                hostname=host,
                ip=host,
                port=int(port) if str(port).isdigit() else 443,
                service_type="siem-observed",
                source="siem:file",
                criticality=event.get("criticality", "medium"),
                siem_tls_version=event.get("tls_version", ""),
                siem_cipher=event.get("cipher", ""),
                siem_event_count=event.get("count", 1),
                tags=event.get("tags", ["siem-event"]),
            ))

        return assets
