"""
CryptoPulse — PKI / Certificate Store Connector
=================================================
Discovers certificates, CAs, and key material metadata from
internal PKI infrastructure.

Supported providers:
  - HashiCorp Vault (PKI secrets engine)
  - Microsoft AD CS (certutil / DCOM)
  - EJBCA (REST API)
  - Local certificate directories (file scan)
  - Custom JSON export (cert_inventory.json)
"""

import logging
import os
from pathlib import Path
from typing import List
from datetime import datetime, timezone
from scanner.connectors import BaseConnector, make_asset

logger = logging.getLogger("cryptopulse.connectors.pki")


class PKIConnector(BaseConnector):
    CONNECTOR_NAME = "pki"

    async def _discover_from_api(self, domain: str = None) -> List[dict]:
        provider = self.provider
        api_cfg = self.config.get("api", {})

        if provider == "vault":
            return await self._vault_discover(api_cfg, domain)
        elif provider == "adcs":
            return await self._adcs_discover(api_cfg, domain)
        elif provider == "ejbca":
            return await self._ejbca_discover(api_cfg, domain)
        elif provider == "certdir":
            return await self._certdir_discover(api_cfg, domain)
        else:
            logger.warning(f"[PKI] Unknown provider: {provider}")
            return []

    async def _vault_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        HashiCorp Vault PKI secrets engine.
        Lists issued certificates with key algorithm, expiry, SANs.
        """
        base_url = api_cfg.get("base_url", "").rstrip("/")
        token = api_cfg.get("token", "")
        pki_mount = api_cfg.get("pki_mount", "pki")
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url or not token:
            return []

        import httpx
        headers = {"X-Vault-Token": token}
        assets = []

        try:
            async with httpx.AsyncClient(verify=tls_verify, timeout=self.timeout) as client:
                # 1. List all issued certificates
                list_resp = await client.request(
                    "LIST",
                    f"{base_url}/v1/{pki_mount}/certs",
                    headers=headers
                )
                serials = list_resp.json().get("data", {}).get("keys", [])

                logger.info(f"[PKI] Vault: found {len(serials)} certificates")

                # 2. Get details for each certificate
                for serial in serials[:500]:  # Cap at 500
                    try:
                        cert_resp = await client.get(
                            f"{base_url}/v1/{pki_mount}/cert/{serial}",
                            headers=headers
                        )
                        cert_data = cert_resp.json().get("data", {})

                        # Parse the PEM certificate
                        pem = cert_data.get("certificate", "")
                        cert_info = self._parse_pem_cert(pem)

                        if not cert_info:
                            continue

                        cn = cert_info.get("subject_cn", "")
                        sans = cert_info.get("san", [])

                        # Filter by domain
                        if domain:
                            match = domain.lower() in cn.lower()
                            if not match:
                                match = any(domain.lower() in s.lower() for s in sans)
                            if not match:
                                continue

                        # Create asset for the certificate's primary hostname
                        primary_host = cn or (sans[0] if sans else serial)

                        assets.append(make_asset(
                            hostname=primary_host,
                            ip="",
                            port=443,
                            service_type="certificate",
                            source="pki:vault",
                            criticality=self._cert_criticality(cert_info),
                            cert_serial=serial,
                            cert_cn=cn,
                            cert_san=sans,
                            cert_issuer=cert_info.get("issuer", ""),
                            cert_not_before=cert_info.get("not_before", ""),
                            cert_not_after=cert_info.get("not_after", ""),
                            cert_key_algo=cert_info.get("key_algorithm", ""),
                            cert_key_size=cert_info.get("key_size", 0),
                            cert_sig_algo=cert_info.get("signature_algorithm", ""),
                            cert_is_ca=cert_info.get("is_ca", False),
                            tags=["certificate", "vault"],
                        ))

                    except Exception as e:
                        logger.debug(f"[PKI] Vault cert {serial}: {e}")
                        continue

                # 3. Get CA certificate info
                try:
                    ca_resp = await client.get(
                        f"{base_url}/v1/{pki_mount}/ca/pem",
                        headers=headers
                    )
                    ca_pem = ca_resp.text
                    ca_info = self._parse_pem_cert(ca_pem)
                    if ca_info:
                        assets.append(make_asset(
                            hostname=f"CA:{ca_info.get('subject_cn', pki_mount)}",
                            ip="",
                            port=0,
                            service_type="certificate-authority",
                            source="pki:vault",
                            criticality="critical",
                            cert_cn=ca_info.get("subject_cn", ""),
                            cert_key_algo=ca_info.get("key_algorithm", ""),
                            cert_key_size=ca_info.get("key_size", 0),
                            cert_sig_algo=ca_info.get("signature_algorithm", ""),
                            cert_not_after=ca_info.get("not_after", ""),
                            tags=["ca", "root-ca", "vault"],
                        ))
                except Exception:
                    pass

                # 4. Get CRL info
                try:
                    crl_resp = await client.get(
                        f"{base_url}/v1/{pki_mount}/crl",
                        headers=headers
                    )
                    if crl_resp.status_code == 200:
                        assets.append(make_asset(
                            hostname=f"CRL:{pki_mount}",
                            ip="",
                            port=0,
                            service_type="crl",
                            source="pki:vault",
                            tags=["crl"],
                        ))
                except Exception:
                    pass

        except Exception as e:
            logger.error(f"[PKI] Vault error: {e}")

        logger.info(f"[PKI] Vault: discovered {len(assets)} certificate assets")
        return assets

    async def _adcs_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """
        Microsoft AD CS — query via certutil or DCOM.
        In practice, bank exports cert data to JSON for air-gapped use.
        """
        ca_server = api_cfg.get("ca_server", "")
        ca_name = api_cfg.get("ca_name", "")

        if not ca_server:
            logger.info("[PKI] AD CS: using file mode (no ca_server)")
            return await self._discover_from_file(domain)

        # AD CS REST API is limited; typically we'd use certutil exports
        # For now, fall back to file mode with guidance
        logger.info("[PKI] AD CS: use 'certutil -view -out ... > cert_inventory.json' to export")
        return await self._discover_from_file(domain)

    async def _ejbca_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """EJBCA REST API for certificate discovery."""
        base_url = api_cfg.get("base_url", "").rstrip("/")
        token = api_cfg.get("token", api_cfg.get("api_key", ""))
        tls_verify = api_cfg.get("tls_verify", False)

        if not base_url:
            return []

        headers = {"Authorization": f"Bearer {token}"}
        assets = []

        try:
            # Search certificates
            search_body = {
                "max_number_of_results": 500,
                "criteria": [
                    {"property": "STATUS", "value": "CERT_ACTIVE", "operation": "EQUAL"}
                ]
            }
            data = await self._http_post(
                f"{base_url}/ejbca/ejbca-rest-api/v1/certificate/search",
                data=search_body,
                headers=headers,
                verify=tls_verify
            )

            for cert in data.get("certificates", []):
                cn = cert.get("subject_dn", "").split("CN=")[-1].split(",")[0] if "CN=" in cert.get("subject_dn", "") else ""
                if domain and domain.lower() not in cn.lower():
                    continue

                assets.append(make_asset(
                    hostname=cn or cert.get("serial_number", ""),
                    ip="",
                    port=443,
                    service_type="certificate",
                    source="pki:ejbca",
                    criticality="high",
                    cert_serial=cert.get("serial_number", ""),
                    cert_cn=cn,
                    cert_fingerprint=cert.get("fingerprint", ""),
                    cert_not_after=cert.get("not_after", ""),
                    cert_status=cert.get("status", ""),
                ))

        except Exception as e:
            logger.error(f"[PKI] EJBCA error: {e}")

        return assets

    async def _certdir_discover(self, api_cfg: dict, domain: str = None) -> List[dict]:
        """Scan local certificate directories for PEM/DER files."""
        cert_dirs = api_cfg.get("cert_dirs", ["/etc/ssl/certs"])
        assets = []

        for cert_dir in cert_dirs:
            cert_path = Path(cert_dir)
            if not cert_path.exists():
                logger.warning(f"[PKI] Directory not found: {cert_dir}")
                continue

            for ext in ["*.pem", "*.crt", "*.cer", "*.der"]:
                for cert_file in cert_path.glob(ext):
                    try:
                        with open(cert_file, "r") as f:
                            pem_data = f.read()

                        cert_info = self._parse_pem_cert(pem_data)
                        if not cert_info:
                            continue

                        cn = cert_info.get("subject_cn", "")
                        if domain and domain.lower() not in cn.lower():
                            continue

                        assets.append(make_asset(
                            hostname=cn or cert_file.name,
                            ip="",
                            port=443,
                            service_type="certificate",
                            source=f"pki:certdir:{cert_dir}",
                            criticality=self._cert_criticality(cert_info),
                            cert_cn=cn,
                            cert_file=str(cert_file),
                            cert_key_algo=cert_info.get("key_algorithm", ""),
                            cert_key_size=cert_info.get("key_size", 0),
                            cert_sig_algo=cert_info.get("signature_algorithm", ""),
                            cert_not_after=cert_info.get("not_after", ""),
                        ))

                    except Exception as e:
                        logger.debug(f"[PKI] Error reading {cert_file}: {e}")

        return assets

    async def _discover_from_file(self, domain: str = None) -> List[dict]:
        """Read certificate inventory from JSON (existing cert_inventory.json format)."""
        data = self._load_json_file()
        if not data:
            return []

        assets = []
        certs = data.get("certificates", data.get("certs", []))

        for cert in certs:
            cn = cert.get("subject_cn", cert.get("common_name", ""))
            sans = cert.get("san", cert.get("subject_alternative_names", []))

            if domain:
                match = domain.lower() in cn.lower()
                if not match:
                    match = any(domain.lower() in s.lower() for s in sans)
                if not match:
                    continue

            assets.append(make_asset(
                hostname=cn or (sans[0] if sans else "unknown"),
                ip="",
                port=443,
                service_type="certificate",
                source="pki:file",
                criticality=self._file_cert_criticality(cert),
                cert_cn=cn,
                cert_san=sans,
                cert_issuer=cert.get("issuer", ""),
                cert_serial=cert.get("serial_number", ""),
                cert_not_before=cert.get("not_before", ""),
                cert_not_after=cert.get("not_after", ""),
                cert_key_algo=cert.get("key_algorithm", ""),
                cert_key_size=cert.get("key_size", 0),
                cert_sig_algo=cert.get("signature_algorithm", ""),
                cert_fingerprint=cert.get("fingerprint_sha256", ""),
                cert_associated_hosts=cert.get("associated_hosts", []),
                tags=["certificate"],
            ))

        logger.info(f"[PKI] File: loaded {len(assets)} certificates")
        return assets

    @staticmethod
    def _parse_pem_cert(pem_data: str) -> dict:
        """Parse PEM certificate and extract crypto-relevant fields."""
        if not pem_data or "BEGIN CERTIFICATE" not in pem_data:
            return {}

        try:
            from cryptography import x509
            from cryptography.hazmat.primitives import serialization
            from cryptography.hazmat.primitives.asymmetric import rsa, ec, ed25519, ed448

            cert = x509.load_pem_x509_certificate(pem_data.encode())

            # Extract subject CN
            cn = ""
            try:
                cn = cert.subject.get_attributes_for_oid(x509.oid.NameOID.COMMON_NAME)[0].value
            except (IndexError, Exception):
                pass

            # Extract SANs
            sans = []
            try:
                san_ext = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName)
                sans = san_ext.value.get_values_for_type(x509.DNSName)
            except Exception:
                pass

            # Key algorithm and size
            pub_key = cert.public_key()
            key_algo = "unknown"
            key_size = 0
            if isinstance(pub_key, rsa.RSAPublicKey):
                key_algo = "RSA"
                key_size = pub_key.key_size
            elif isinstance(pub_key, ec.EllipticCurvePublicKey):
                key_algo = f"ECDSA-{pub_key.curve.name}"
                key_size = pub_key.curve.key_size
            elif isinstance(pub_key, (ed25519.Ed25519PublicKey,)):
                key_algo = "Ed25519"
                key_size = 256
            elif isinstance(pub_key, (ed448.Ed448PublicKey,)):
                key_algo = "Ed448"
                key_size = 448

            # Check if CA
            is_ca = False
            try:
                bc = cert.extensions.get_extension_for_class(x509.BasicConstraints)
                is_ca = bc.value.ca
            except Exception:
                pass

            # Issuer
            issuer = ""
            try:
                issuer = cert.issuer.get_attributes_for_oid(x509.oid.NameOID.COMMON_NAME)[0].value
            except Exception:
                pass

            return {
                "subject_cn": cn,
                "san": sans,
                "issuer": issuer,
                "serial_number": format(cert.serial_number, 'x'),
                "not_before": cert.not_valid_before_utc.isoformat() if hasattr(cert, 'not_valid_before_utc') else str(cert.not_valid_before),
                "not_after": cert.not_valid_after_utc.isoformat() if hasattr(cert, 'not_valid_after_utc') else str(cert.not_valid_after),
                "key_algorithm": key_algo,
                "key_size": key_size,
                "signature_algorithm": cert.signature_algorithm_oid._name if hasattr(cert.signature_algorithm_oid, '_name') else str(cert.signature_algorithm_oid.dotted_string),
                "is_ca": is_ca,
            }

        except ImportError:
            logger.warning("[PKI] cryptography library not available for PEM parsing")
            return {}
        except Exception as e:
            logger.debug(f"[PKI] PEM parse error: {e}")
            return {}

    @staticmethod
    def _cert_criticality(cert_info: dict) -> str:
        """Determine criticality based on cert properties."""
        if cert_info.get("is_ca"):
            return "critical"
        key_algo = cert_info.get("key_algorithm", "")
        key_size = cert_info.get("key_size", 0)
        sig_algo = cert_info.get("signature_algorithm", "")

        # Weak crypto = critical
        if "RSA" in key_algo and key_size < 2048:
            return "critical"
        if "sha1" in sig_algo.lower() or "md5" in sig_algo.lower():
            return "critical"
        if "RSA" in key_algo and key_size < 4096:
            return "high"
        return "medium"

    @staticmethod
    def _file_cert_criticality(cert: dict) -> str:
        """Criticality from file-based cert data."""
        key_algo = cert.get("key_algorithm", "")
        key_size = cert.get("key_size", 0)
        sig_algo = cert.get("signature_algorithm", "")

        if "RSA" in key_algo and key_size < 2048:
            return "critical"
        if "sha1" in sig_algo.lower():
            return "critical"
        if "RSA" in key_algo and key_size <= 2048:
            return "high"
        return "medium"
