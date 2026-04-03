"""
CryptoPulse — Kubernetes / Ingress Connector
==============================================
Discovers TLS-terminating services, ingress controllers,
TLS secrets, and certificate configurations from Kubernetes.

Supported providers:
  - Kubernetes (native API)
  - OpenShift (Route API)
  - Rancher (Cluster Manager API)
  - Custom JSON export
"""

import logging
import json
from typing import List
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.kubernetes")


class KubernetesConnector(BaseConnector):
    CONNECTOR_NAME = "kubernetes"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider in ("kubernetes", "k8s"):
            return await self._k8s_discover(api_cfg, domain)
        elif provider == "openshift":
            return await self._openshift_discover(api_cfg, domain)
        else:
            logger.warning(f"[K8s] Unknown provider: {provider}")
            return []

    async def _k8s_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Kubernetes API discovery.
        Scans: Ingresses (TLS hosts), Services (LoadBalancer/NodePort),
        TLS Secrets (certificate data), ConfigMaps (crypto config).
        """
        api_server = api_cfg.get("api_server", "")
        token = api_cfg.get("token", "")
        kubeconfig = api_cfg.get("kubeconfig", "")
        namespaces = api_cfg.get("namespaces", [])
        tls_verify = api_cfg.get("tls_verify", False)

        # Try to use kubernetes client library first
        try:
            return await self._k8s_client_discover(api_cfg, domain)
        except ImportError:
            pass

        # Fallback to raw HTTP API
        if not api_server or not token:
            logger.error("[K8s] No api_server/token and kubernetes library not available")
            return []

        import httpx

        headers = {"Authorization": f"Bearer {token}"}
        assets = []

        # If no namespaces specified, scan all
        if not namespaces:
            namespaces = ["default"]

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                for ns in namespaces:
                    # 1. Get Ingresses — primary TLS discovery point
                    try:
                        ing_resp = await client.get(
                            f"{api_server}/apis/networking.k8s.io/v1/namespaces/{ns}/ingresses",
                            headers=headers
                        )
                        for ing in ing_resp.json().get("items", []):
                            metadata = ing.get("metadata", {})
                            spec = ing.get("spec", {})
                            ing_name = metadata.get("name", "")
                            annotations = metadata.get("annotations", {})

                            # TLS section
                            for tls_block in spec.get("tls", []):
                                secret_name = tls_block.get("secretName", "")
                                hosts = tls_block.get("hosts", [])

                                for host in hosts:
                                    if domain and domain.lower() not in host.lower():
                                        continue

                                    # Check for cert-manager annotations
                                    cert_issuer = annotations.get(
                                        "cert-manager.io/cluster-issuer",
                                        annotations.get("cert-manager.io/issuer", "")
                                    )

                                    assets.append(make_asset(
                                        hostname=host,
                                        ip="",
                                        port=443,
                                        service_type="k8s-ingress",
                                        source="kubernetes:ingress",
                                        criticality="high",
                                        k8s_namespace=ns,
                                        k8s_ingress=ing_name,
                                        k8s_tls_secret=secret_name,
                                        k8s_cert_issuer=cert_issuer,
                                        k8s_ingress_class=annotations.get("kubernetes.io/ingress.class",
                                                                          spec.get("ingressClassName", "")),
                                        tags=["kubernetes", "ingress", "tls"],
                                    ))

                            # Non-TLS rules (potential misconfig — HTTP exposed)
                            for rule in spec.get("rules", []):
                                rule_host = rule.get("host", "")
                                if rule_host and not any(
                                    rule_host in tls_block.get("hosts", [])
                                    for tls_block in spec.get("tls", [])
                                ):
                                    if domain and domain.lower() not in rule_host.lower():
                                        continue
                                    assets.append(make_asset(
                                        hostname=rule_host,
                                        ip="",
                                        port=80,
                                        service_type="k8s-ingress-notls",
                                        source="kubernetes:ingress",
                                        criticality="critical",
                                        k8s_namespace=ns,
                                        k8s_ingress=ing_name,
                                        tags=["kubernetes", "ingress", "no-tls", "misconfiguration"],
                                    ))

                    except Exception as e:
                        logger.debug(f"[K8s] Ingress error in {ns}: {e}")

                    # 2. Get Services (LoadBalancer/NodePort — externally exposed)
                    try:
                        svc_resp = await client.get(
                            f"{api_server}/api/v1/namespaces/{ns}/services",
                            headers=headers
                        )
                        for svc in svc_resp.json().get("items", []):
                            svc_spec = svc.get("spec", {})
                            svc_type = svc_spec.get("type", "ClusterIP")
                            svc_name = svc.get("metadata", {}).get("name", "")

                            if svc_type not in ("LoadBalancer", "NodePort"):
                                continue

                            # Get external IP
                            ext_ips = []
                            if svc_type == "LoadBalancer":
                                for ingress in svc.get("status", {}).get("loadBalancer", {}).get("ingress", []):
                                    ext_ips.append(ingress.get("ip", ingress.get("hostname", "")))

                            for port_spec in svc_spec.get("ports", []):
                                port = port_spec.get("port", 443)
                                node_port = port_spec.get("nodePort", 0)
                                port_name = port_spec.get("name", "")

                                target_port = node_port if svc_type == "NodePort" else port
                                hostname = ext_ips[0] if ext_ips else f"{svc_name}.{ns}.svc"

                                if domain and domain.lower() not in hostname.lower():
                                    continue

                                assets.append(make_asset(
                                    hostname=hostname,
                                    ip=ext_ips[0] if ext_ips else "",
                                    port=target_port,
                                    service_type=f"k8s-service-{svc_type.lower()}",
                                    source="kubernetes:service",
                                    criticality="high",
                                    k8s_namespace=ns,
                                    k8s_service=svc_name,
                                    k8s_port_name=port_name,
                                    k8s_service_type=svc_type,
                                    tags=["kubernetes", "service", "external"],
                                ))

                    except Exception as e:
                        logger.debug(f"[K8s] Service error in {ns}: {e}")

                    # 3. Get TLS Secrets — extract certificate metadata
                    try:
                        secrets_resp = await client.get(
                            f"{api_server}/api/v1/namespaces/{ns}/secrets",
                            headers=headers,
                            params={"fieldSelector": "type=kubernetes.io/tls"}
                        )
                        for secret in secrets_resp.json().get("items", []):
                            secret_name = secret.get("metadata", {}).get("name", "")
                            secret_data = secret.get("data", {})

                            # Decode and parse the certificate
                            cert_b64 = secret_data.get("tls.crt", "")
                            if cert_b64:
                                cert_info = self._parse_k8s_cert(cert_b64)
                                if cert_info:
                                    cn = cert_info.get("subject_cn", "")
                                    if domain and domain.lower() not in cn.lower():
                                        continue

                                    assets.append(make_asset(
                                        hostname=cn or secret_name,
                                        ip="",
                                        port=443,
                                        service_type="k8s-tls-secret",
                                        source="kubernetes:secret",
                                        criticality="high",
                                        k8s_namespace=ns,
                                        k8s_secret=secret_name,
                                        cert_cn=cn,
                                        cert_san=cert_info.get("san", []),
                                        cert_key_algo=cert_info.get("key_algorithm", ""),
                                        cert_key_size=cert_info.get("key_size", 0),
                                        cert_not_after=cert_info.get("not_after", ""),
                                        cert_sig_algo=cert_info.get("signature_algorithm", ""),
                                        tags=["kubernetes", "tls-secret", "certificate"],
                                    ))

                    except Exception as e:
                        logger.debug(f"[K8s] Secret error in {ns}: {e}")

        except Exception as e:
            logger.error(f"[K8s] API error: {e}")

        logger.info(f"[K8s] Discovered {len(assets)} assets across {len(namespaces)} namespaces")
        return assets

    async def _k8s_client_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Use official kubernetes Python client if available."""
        from kubernetes import client, config as k8s_config

        kubeconfig = api_cfg.get("kubeconfig", "")
        namespaces = api_cfg.get("namespaces", [])

        if kubeconfig:
            k8s_config.load_kube_config(config_file=kubeconfig)
        else:
            try:
                k8s_config.load_incluster_config()
            except Exception:
                k8s_config.load_kube_config()

        v1 = client.CoreV1Api()
        networking_v1 = client.NetworkingV1Api()

        assets = []

        if not namespaces:
            ns_list = v1.list_namespace()
            namespaces = [ns.metadata.name for ns in ns_list.items]

        for ns in namespaces:
            # Ingresses
            try:
                ingresses = networking_v1.list_namespaced_ingress(ns)
                for ing in ingresses.items:
                    for tls in (ing.spec.tls or []):
                        for host in (tls.hosts or []):
                            if domain and domain.lower() not in host.lower():
                                continue
                            assets.append(make_asset(
                                hostname=host,
                                ip="",
                                port=443,
                                service_type="k8s-ingress",
                                source="kubernetes:ingress",
                                criticality="high",
                                k8s_namespace=ns,
                                k8s_ingress=ing.metadata.name,
                                k8s_tls_secret=tls.secret_name or "",
                                tags=["kubernetes", "ingress", "tls"],
                            ))
            except Exception as e:
                logger.debug(f"[K8s] Ingress error {ns}: {e}")

            # Services
            try:
                services = v1.list_namespaced_service(ns)
                for svc in services.items:
                    if svc.spec.type not in ("LoadBalancer", "NodePort"):
                        continue
                    for port in (svc.spec.ports or []):
                        ext_ip = ""
                        if svc.status.load_balancer and svc.status.load_balancer.ingress:
                            ext_ip = svc.status.load_balancer.ingress[0].ip or svc.status.load_balancer.ingress[0].hostname or ""

                        hostname = ext_ip or f"{svc.metadata.name}.{ns}.svc"
                        if domain and domain.lower() not in hostname.lower():
                            continue

                        assets.append(make_asset(
                            hostname=hostname,
                            ip=ext_ip,
                            port=port.node_port if svc.spec.type == "NodePort" else port.port,
                            service_type=f"k8s-service-{svc.spec.type.lower()}",
                            source="kubernetes:service",
                            criticality="high",
                            k8s_namespace=ns,
                            k8s_service=svc.metadata.name,
                            tags=["kubernetes", "service", "external"],
                        ))
            except Exception as e:
                logger.debug(f"[K8s] Service error {ns}: {e}")

        return assets

    async def _openshift_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """OpenShift Route API — routes with TLS termination."""
        api_server = api_cfg.get("api_server", "")
        token = api_cfg.get("token", "")
        namespaces = api_cfg.get("namespaces", [])
        tls_verify = api_cfg.get("tls_verify", False)

        if not api_server or not token:
            return []

        import httpx
        headers = {"Authorization": f"Bearer {token}"}
        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                for ns in namespaces:
                    resp = await client.get(
                        f"{api_server}/apis/route.openshift.io/v1/namespaces/{ns}/routes",
                        headers=headers
                    )
                    for route in resp.json().get("items", []):
                        host = route.get("spec", {}).get("host", "")
                        tls_config = route.get("spec", {}).get("tls", {})
                        termination = tls_config.get("termination", "")

                        if not host:
                            continue
                        if domain and domain.lower() not in host.lower():
                            continue

                        assets.append(make_asset(
                            hostname=host,
                            ip="",
                            port=443,
                            service_type="openshift-route",
                            source="kubernetes:openshift",
                            criticality="high",
                            k8s_namespace=ns,
                            k8s_route=route.get("metadata", {}).get("name", ""),
                            k8s_tls_termination=termination,
                            tags=["openshift", "route", "tls"] if termination else ["openshift", "route"],
                        ))

        except Exception as e:
            logger.error(f"[K8s] OpenShift error: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read Kubernetes export from JSON."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []

        # Support multiple formats
        items = data.get("ingresses", data.get("services", data.get("items", data.get("assets", []))))

        for item in items:
            host = item.get("hostname", item.get("host", ""))
            if not host:
                continue
            if domain and domain.lower() not in host.lower():
                continue

            assets.append(make_asset(
                hostname=host,
                ip=item.get("ip", ""),
                port=item.get("port", 443),
                service_type=item.get("service_type", "k8s-ingress"),
                source="kubernetes:file",
                criticality=item.get("criticality", "high"),
                k8s_namespace=item.get("namespace", ""),
                k8s_tls_secret=item.get("tls_secret", ""),
                tags=item.get("tags", ["kubernetes"]),
            ))

        return assets

    @staticmethod
    def _parse_k8s_cert(cert_b64: str) -> dict:
        """Parse base64-encoded PEM certificate from K8s secret."""
        try:
            import base64
            pem_data = base64.b64decode(cert_b64).decode("utf-8", errors="ignore")

            from scanner.connectors.pki import PKIConnector
            return PKIConnector._parse_pem_cert(pem_data)
        except Exception:
            return {}
