"""
Backend feature tests for CryptoPulse — every major frontend-visible endpoint.
Uses FastAPI TestClient (no real network calls for structure tests).
"""
import pytest


# ─────────────────────────────────────────────────────────────────────────────
# Root / Health
# ─────────────────────────────────────────────────────────────────────────────

class TestHealth:
    def test_root_returns_200(self, client):
        r = client.get("/")
        assert r.status_code == 200

    def test_root_has_status_field(self, client):
        data = client.get("/").json()
        assert "status" in data
        assert "version" in data
        assert data["version"] == "2.0"

    def test_root_has_bank_counts(self, client):
        data = client.get("/").json()
        assert "totalBanks" in data
        assert data["totalBanks"] > 0

    def test_responsible_scanning_policy(self, client):
        r = client.get("/responsible-scanning")
        assert r.status_code == 200
        data = r.json()
        assert "principles" in data
        assert "rate_limits" in data

    def test_openapi_schema(self, client):
        r = client.get("/openapi.json")
        assert r.status_code == 200
        schema = r.json()
        assert "paths" in schema
        assert "info" in schema


# ─────────────────────────────────────────────────────────────────────────────
# Banks / Leaderboard  (Dashboard + Leaderboard page)
# ─────────────────────────────────────────────────────────────────────────────

class TestBanks:
    def test_get_banks_returns_banks_key(self, client):
        r = client.get("/api/banks")
        assert r.status_code == 200
        data = r.json()
        # Response is {"banks": [...]}
        assert "banks" in data
        assert isinstance(data["banks"], list)
        assert len(data["banks"]) >= 10

    def test_bank_has_required_fields(self, client):
        banks = client.get("/api/banks").json()["banks"]
        required = {"id", "name", "domain"}
        for bank in banks:
            missing = required - bank.keys()
            assert not missing, f"Bank {bank.get('name')} missing: {missing}"

    def test_get_bank_by_id(self, client):
        banks = client.get("/api/banks").json()["banks"]
        first_id = banks[0]["id"]
        r = client.get(f"/api/banks/{first_id}")
        assert r.status_code == 200
        data = r.json()
        assert data["id"] == first_id

    def test_get_bank_invalid_id(self, client):
        r = client.get("/api/banks/nonexistent-id-xyz")
        assert r.status_code == 404

    def test_leaderboard_endpoint(self, client):
        r = client.get("/api/leaderboard")
        assert r.status_code in (200, 503)

    def test_scan_history_endpoint(self, client):
        r = client.get("/api/scan-history")
        assert r.status_code == 200

    def test_scan_all_banks_trigger(self, client):
        r = client.post("/api/banks/scan-all")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "scanning"


# ─────────────────────────────────────────────────────────────────────────────
# Tier / Config  (Dashboard, Results, Leaderboard pages)
# ─────────────────────────────────────────────────────────────────────────────

class TestConfig:
    def test_tier_config_returns_200(self, client):
        assert client.get("/api/config/tiers").status_code == 200

    def test_tier_config_has_all_tiers(self, client):
        data = client.get("/api/config/tiers").json()
        expected_tiers = {"migration-ready", "moderate", "challenging", "at-risk", "critical"}
        tiers = data.get("tiers", data)
        assert expected_tiers <= set(tiers.keys())

    def test_tier_config_has_layer_weights(self, client):
        data = client.get("/api/config/tiers").json()
        assert "layers" in data

    def test_tier_config_has_data_classes(self, client):
        data = client.get("/api/config/tiers").json()
        # Key is camelCase: dataClasses
        assert "dataClasses" in data or "data_classes" in data

    def test_tier_config_has_risk_timelines(self, client):
        data = client.get("/api/config/tiers").json()
        assert "riskTimelines" in data or "risk_timelines" in data


# ─────────────────────────────────────────────────────────────────────────────
# Scan initiation  (Scanning page)
# ─────────────────────────────────────────────────────────────────────────────

class TestScanInit:
    def test_post_scan_start_valid_domain(self, client):
        r = client.post("/api/scan/start", json={"domain": "example.com"})
        assert r.status_code in (200, 201, 429)

    def test_post_scan_start_returns_scan_id(self, client):
        r = client.post("/api/scan/start", json={"domain": "example.com"})
        if r.status_code in (200, 201):
            data = r.json()
            assert "scanId" in data or "scan_id" in data or "id" in data

    def test_post_scan_start_invalid_domain(self, client):
        r = client.post("/api/scan/start", json={"domain": "not_a_domain!!!"})
        assert r.status_code in (400, 422)

    def test_post_scan_start_missing_domain(self, client):
        r = client.post("/api/scan/start", json={})
        assert r.status_code == 422

    def test_quick_scan_valid_domain(self, client):
        r = client.get("/api/quick-scan/example.com")
        assert r.status_code in (200, 429, 503)

    def test_quick_scan_invalid_domain(self, client):
        r = client.get("/api/quick-scan/not_valid!!!")
        assert r.status_code in (400, 422)

    def test_bulk_scan_initiation(self, client):
        r = client.post("/api/scan/bulk", json={"domains": ["example.com", "google.com"]})
        assert r.status_code in (200, 201, 429)


# ─────────────────────────────────────────────────────────────────────────────
# Scan results retrieval  (Results page)
# ─────────────────────────────────────────────────────────────────────────────

class TestScanResults:
    def test_get_scan_unknown_id(self, client):
        r = client.get("/api/scan/nonexistent-scan-id")
        assert r.status_code == 404

    def test_get_results_unknown_id(self, client):
        r = client.get("/api/results/nonexistent-scan-id")
        assert r.status_code == 404

    def test_get_cbom_unknown_id(self, client):
        r = client.get("/api/cbom/nonexistent-scan-id")
        assert r.status_code == 404

    def test_get_pdf_report_unknown_id(self, client):
        r = client.get("/api/reports/nonexistent-scan-id/pdf")
        assert r.status_code == 404

    def test_get_presentation_unknown_id(self, client):
        r = client.get("/api/presentation/nonexistent-scan-id")
        assert r.status_code == 404

    def test_get_confidence_unknown_id(self, client):
        r = client.get("/api/confidence/nonexistent-scan-id")
        assert r.status_code == 404

    def test_get_pqc_certificate_unknown_id(self, client):
        r = client.get("/api/scan/nonexistent-scan-id/pqc-certificate")
        assert r.status_code == 404

    def test_get_root_cause_analysis_unknown_id(self, client):
        r = client.get("/api/scan/nonexistent-scan-id/root-cause-analysis")
        assert r.status_code == 404

    def test_get_quantum_simulation_unknown_id(self, client):
        r = client.get("/api/scan/nonexistent-scan-id/quantum-simulation")
        assert r.status_code == 404

    def test_share_endpoint_unknown_id(self, client):
        r = client.get("/api/share/nonexistent-scan-id")
        assert r.status_code == 404


# ─────────────────────────────────────────────────────────────────────────────
# OSINT  (Results page vendor section)
# ─────────────────────────────────────────────────────────────────────────────

class TestOSINT:
    def test_osint_domain_endpoint(self, client):
        r = client.get("/api/osint/example.com")
        assert r.status_code in (200, 429, 503)

    def test_osint_scan_unknown_id(self, client):
        r = client.get("/api/osint/scan/nonexistent-id")
        assert r.status_code == 404


# ─────────────────────────────────────────────────────────────────────────────
# Integrations  (Settings page — all require scan_id in body)
# ─────────────────────────────────────────────────────────────────────────────

class TestIntegrations:
    def test_get_integration_settings(self, client):
        assert client.get("/api/settings/integrations").status_code == 200

    def test_post_integration_settings(self, client):
        r = client.post("/api/settings/integrations", json={
            "slack_webhook_url": "",
            "jira_url": "",
            "jira_email": "",
            "jira_api_token": "",
            "jira_project_key": "",
        })
        assert r.status_code == 200

    def test_post_slack_integration(self, client):
        # Endpoint requires scan_id + webhook_url
        r = client.post("/api/integrations/slack", json={
            "scan_id": "test-id",
            "webhook_url": "https://hooks.slack.com/test"
        })
        assert r.status_code in (200, 400, 404)

    def test_post_teams_integration(self, client):
        r = client.post("/api/integrations/teams", json={
            "scan_id": "test-id",
            "webhook_url": "https://outlook.office.com/webhook/test"
        })
        assert r.status_code in (200, 400, 404)

    def test_post_siem_integration(self, client):
        r = client.post("/api/integrations/siem", json={
            "scan_id": "test-id",
            "endpoint": "https://siem.example.com",
            "api_key": "test-key"
        })
        assert r.status_code in (200, 400, 404)

    def test_post_email_integration(self, client):
        r = client.post("/api/integrations/email", json={
            "scan_id": "test-id",
            "smtp_host": "smtp.example.com",
            "smtp_port": 587,
            "smtp_user": "user@example.com",
            "smtp_password": "password",
            "recipients": ["test@example.com"]
        })
        assert r.status_code in (200, 400, 404)


# ─────────────────────────────────────────────────────────────────────────────
# Alerts  (Landing page signup)
# ─────────────────────────────────────────────────────────────────────────────

class TestAlerts:
    def test_alert_signup_valid(self, client):
        r = client.post("/api/alerts/signup", json={
            "email": "test@example.com",
            "domain": "example.com"
        })
        assert r.status_code in (200, 201)

    def test_alert_signup_missing_email(self, client):
        r = client.post("/api/alerts/signup", json={"domain": "example.com"})
        assert r.status_code == 422


# ─────────────────────────────────────────────────────────────────────────────
# Drift / Rescan  (Dashboard drift detection)
# ─────────────────────────────────────────────────────────────────────────────

class TestDriftRescan:
    def test_drift_unknown_domain(self, client):
        r = client.get("/api/drift/unknowndomain.example.com")
        assert r.status_code in (200, 404)

    def test_rescan_unknown_domain(self, client):
        r = client.post("/api/rescan/unknowndomain.example.com")
        assert r.status_code in (200, 404, 429)


# ─────────────────────────────────────────────────────────────────────────────
# Docs / API info  (ApiDocs page)
# ─────────────────────────────────────────────────────────────────────────────

class TestDocs:
    def test_docs_info_endpoint(self, client):
        assert client.get("/api/docs-info").status_code == 200

    def test_swagger_ui(self, client):
        assert client.get("/docs").status_code == 200


# ─────────────────────────────────────────────────────────────────────────────
# QMS Engine unit tests  (pure logic, no network)
# ─────────────────────────────────────────────────────────────────────────────

class TestQMSEngine:
    def test_get_tier_critical(self):
        from scanner.qms_engine import get_tier
        assert get_tier(10) == "critical"

    def test_get_tier_migration_ready(self):
        from scanner.qms_engine import get_tier
        assert get_tier(85) == "migration-ready"

    def test_calculate_bank_qms_empty(self):
        from scanner.qms_engine import calculate_bank_qms
        result = calculate_bank_qms([])
        assert result["score"] is None or isinstance(result["score"], (int, float))

    def test_calculate_bank_qms_tls13(self):
        from scanner.qms_engine import calculate_bank_qms
        mock_results = [{
            "hostname": "example.com",
            "tls_version": "TLSv1.3",
            "cipher_suite": "TLS_AES_256_GCM_SHA384",
            "key_info": {"algorithm": "EC", "size": 256, "curve": "secp256r1"},
            "cert_days_remaining": 180,
            "deprecated_features": [],
            "error": None,
        }]
        result = calculate_bank_qms(mock_results)
        assert result["score"] is not None
        assert 0 <= result["score"] <= 100

    def test_calculate_confidentiality_horizon(self):
        from scanner.qms_engine import calculate_confidentiality_horizon
        result = calculate_confidentiality_horizon(30)
        assert "hndl_status" in result
        assert "horizon" in result
        assert "crqc_estimate" in result

    def test_get_migration_band(self):
        from scanner.qms_engine import get_migration_band
        band = get_migration_band(70)
        assert "migration_time" in band

    def test_calculate_ecosystem_qms(self):
        from scanner.qms_engine import calculate_ecosystem_qms
        result = calculate_ecosystem_qms({}, bank_qms=60)
        assert "score" in result
        assert "vendor_count" in result
        assert "penalty" in result


# ─────────────────────────────────────────────────────────────────────────────
# Discovery unit tests  (pure logic, no network)
# ─────────────────────────────────────────────────────────────────────────────

class TestDiscovery:
    def test_validate_domain_valid(self):
        from scanner.discovery import validate_domain
        assert validate_domain("example.com") == "example.com"

    def test_validate_domain_strips_protocol(self):
        from scanner.discovery import validate_domain
        assert validate_domain("https://example.com/path") == "example.com"

    def test_validate_domain_invalid(self):
        from scanner.discovery import validate_domain
        with pytest.raises(ValueError):
            validate_domain("not_valid!!!")

    def test_extract_root_domain(self):
        from scanner.discovery import extract_root_domain
        assert extract_root_domain("api.razorpay.com") == "razorpay.com"
        assert extract_root_domain("payments.hdfc.co.in") == "hdfc.co.in"

    def test_is_cdn_edge_domain(self):
        from scanner.discovery import is_cdn_edge_domain
        assert is_cdn_edge_domain("a123.akamaiedge.net") is True
        assert is_cdn_edge_domain("api.razorpay.com") is False
        assert is_cdn_edge_domain("hdfc.cloudfront.net") is True

    def test_classify_subdomain_scannable(self):
        from scanner.discovery import classify_subdomain
        assert classify_subdomain("api.hdfc.com", "hdfc.com") == "scannable"

    def test_classify_subdomain_internal(self):
        from scanner.discovery import classify_subdomain
        assert classify_subdomain("uat.hdfc.com", "hdfc.com") == "internal_skip"

    def test_classify_subdomain_cdn(self):
        from scanner.discovery import classify_subdomain
        result = classify_subdomain("hdfc.akamaiedge.net", "hdfc.com")
        assert result == "cdn_skip"

    def test_classify_vendor_role_payment(self):
        from scanner.discovery import classify_vendor_role
        assert classify_vendor_role("razorpay.com", "pay.hdfc.com") == "Payment Processing"

    def test_classify_vendor_role_cdn(self):
        from scanner.discovery import classify_vendor_role
        assert classify_vendor_role("akamai.com", "www.hdfc.com") == "CDN/Infrastructure"

    def test_extract_cdn_vendor(self):
        from scanner.discovery import extract_cdn_vendor
        assert extract_cdn_vendor("a.akamaiedge.net") == "akamai"
        assert extract_cdn_vendor("x.cloudfront.net") == "aws_cloudfront"
        assert extract_cdn_vendor("y.fastly.net") == "fastly"


# ─────────────────────────────────────────────────────────────────────────────
# CBOM generator unit test
# ─────────────────────────────────────────────────────────────────────────────

class TestCBOM:
    def test_generate_cbom_structure(self):
        from scanner.cbom_generator import generate_cbom
        mock_tls = [{
            "hostname": "example.com",
            "tls_version": "TLSv1.3",
            "cipher_suite": "TLS_AES_256_GCM_SHA384",
            "key_info": {"algorithm": "RSA", "size": 2048},
            "error": None,
        }]
        cbom = generate_cbom(
            scan_id="test-123",
            domain="example.com",
            bank_qms_data={"score": 55, "tier": "moderate"},
            ecosystem_qms_data={"score": 50, "penalty": 5, "vendor_count": 1},
            tls_results=mock_tls,
            vendor_data={},
            confidentiality_horizon={"hndl_status": "WARNING", "horizon": {}, "crqc_estimate": 2030},
        )
        assert cbom is not None
        assert isinstance(cbom, dict)
