# CryptoPulse — Codebase Index

> **Quantum-readiness assessment platform for banking. Air-gapped deployment for PNB bank.**
> Always consult this index before editing any file. Update it after every change.

---

## Quick Reference

| Layer | Key Files |
|---|---|
| API / Orchestration | `main.py` |
| Scanning Pipeline | `scanner/pipeline.py`, `scanner/tls_scanner.py`, `scanner/discovery.py` |
| ML Model | `scanner/ml_model.py`, `scanner/ml_training.py`, `models/` |
| Internal Connectors | `scanner/connectors/` (8 connectors) |
| Database | `db/local_db.py`, `db/auth.py` |
| Frontend Pages | `src/pages/` |
| Frontend Components | `src/components/` |
| Config | `config/connectors.yaml`, `config/asset_inventory.json` |

---

## Root-Level Files

| File | Purpose |
|---|---|
| `main.py` | FastAPI backend (~6500 lines). All API endpoints: auth, scan lifecycle, results, CBOM, PDF, ML risk, connectors, Jira/Slack/SIEM integrations, LLM (Ollama), rate limiting, SSE progress streaming. Entry point for the entire backend. |
| `requirements.txt` | Python dependencies: FastAPI, httpx, cryptography, XGBoost, scikit-learn, pandas, joblib, shap, pyyaml, python-jose, dnspython, reportlab, celery, aiohttp. |
| `package.json` | Node.js frontend manifest: React 19, React Router, Recharts, Lucide icons, Framer Motion, Vite. |
| `docker-compose.yml` | Full-stack orchestration: Redis (broker), Ollama (local LLM), Celery worker, FastAPI backend, Vite frontend. All air-gapped, no external services. |
| `Dockerfile` | Python 3.11-slim container for backend. Installs system crypto deps (libssl, libffi), runs uvicorn on port 8000. |
| `.env.example` | Offline-mode environment template. Documents removed vars (Supabase, Shodan, OpenAI, Gemini). Includes OLLAMA_BASE_URL, JWT_SECRET_KEY, ALLOW_PRIVATE_IPS, REDIS_URL, SQLITE_DB_PATH. |
| `vite.config.js` | Vite build config for React/JSX. |
| `eslint.config.js` | ESLint rules: React hooks, unused vars (allow uppercase), ignores dist/node_modules. |
| `vercel.json` | Vercel deployment config (frontend hosting). |
| `render.yaml` | Render deployment manifest (backend). |
| `IMPLEMENTATION_PLAN.md` | Scanner implementation plan for dual-mode (external + internal) scanning. 5 phases covering scan scope selection, external pipeline, internal pipeline via connectors, cross-zone linking, and zone-grouped reporting. |
| `explain_features.py` | CLI utility to print ML model feature importances and SHAP explanations in human-readable form. |
| `demo_three_scanners.py` | Demo script running TLS, VPN, and API scanner scenarios for presentations. |
| `components.json` | UI component library config (shadcn/ui or similar). |

---

## Config Files (`config/`)

| File | Purpose |
|---|---|
| `config/connectors.yaml` | Master config for all 8 internal system connectors (CMDB, DNS, API Gateway, Load Balancer, Firewall, PKI, SIEM, Kubernetes). Each connector has `enabled`, `mode` (api/file), `provider`, API credentials with `${ENV_VAR}` substitution, and a `file.path` fallback. Target domain: `pnb.bank.in`. |
| `config/asset_inventory.json` | Internal bank asset inventory (replaces Shodan/Censys). JSON array of assets with: hostname, ip, port, service_type, environment, criticality, owner, vendors[], tags. |
| `config/cert_inventory.json` | PKI certificate inventory (replaces Censys cert search). Fields: subject_cn, issuer, serial_number, not_before, not_after, key_algorithm, key_size, signature_algorithm, san[], fingerprint_sha256, associated_hosts[]. |
| `config/internal_subdomains.json` | DNS zone export (replaces crt.sh CT log search). Format: `{"domains": {"pnb.bank.in": ["api.pnb.bank.in", ...]}}`. |

---

## Backend — Database (`db/`)

| File | Purpose |
|---|---|
| `db/__init__.py` | Package init. |
| `db/local_db.py` | SQLite client replacing Supabase. WAL mode, foreign keys enabled. Tables: users, scans (with ml_risk col), banks, alert_signups, scan_history (with ml_risk_class, pqc_label), integration_settings. Functions: `save_scan()`, `get_scan()`, `save_ml_risk()`, `get_ml_risk()`, `list_user_scans()`, `save_bank_scan()`. |
| `db/auth.py` | Local JWT auth replacing Supabase Auth. PBKDF2-HMAC-SHA256 password hashing, JWT create/verify via python-jose (fallback: manual HMAC). Functions: `register_user()`, `login_user()`, `get_user_from_token()`, `get_current_user_id()`, `verify_token()`. |
| `db/run_schema.py` | Legacy one-time PostgreSQL schema setup script (not used in offline mode). |

---

## Backend — Workers (`workers/`)

| File | Purpose |
|---|---|
| `workers/__init__.py` | Package init. |
| `workers/celery_app.py` | Celery config: Redis broker, task routing to queues (scans, quick_scans, osint), JSON serialization, 10-min hard / 9-min soft time limits, concurrency 4. |
| `workers/scan_tasks.py` | Celery tasks: `run_full_scan()`, `run_quick_scan()`, `run_osint_enrichment()`. Updates Celery state machine with progress. Calls scanner pipeline functions. |

---

## Backend — Scanner (`scanner/`)

### Core Models & Pipeline

| File | Purpose |
|---|---|
| `scanner/__init__.py` | Package init — eagerly imports the full scanner chain. **Note**: importing any scanner module triggers this entire chain; requires all deps to be installed. |
| `scanner/models.py` | Pydantic data models: `TLSProbeResult`, `CipherProbeResult`, `CertificateInfo`, `RiskFinding`, `Severity` (CRITICAL/HIGH/MEDIUM/LOW/INFO), `RiskCategory`, `ALPNResult`, `ConsistencyResult`. |
| `scanner/pipeline.py` | Discovery-first scan orchestrator. Scan modes: quick, standard, deep, aggressive. **Scan scopes: external (public-facing), internal (supporting systems via connectors), full (both + cross-zone tracing).** Stages: graph build (crawler) → classify → probe → correlate (vendor linker) → scoring → summary. Stage 1 replaced with `AssetCrawler`; `_stage_correlate()` runs `VendorLinker` after probing. |
| `scanner/asset_graph.py` | Asset graph data model. `NodeType` enum (domain/hostname/ip/vip/api_route/vpn_endpoint/certificate/vendor/service), `EdgeType` enum (resolves_to/cname_to/uses_cert/backed_by/routed_to/nat_to/uses_vendor/subdomain_of/cert_san/fronted_by/ingress_for). `AssetNode`, `AssetEdge` dataclasses. `AssetGraph` class with `add_node()`, `add_edge()`, `get_node()`, `nodes_by_type()`, `to_dict()`, `summary()`. |
| `scanner/crawler.py` | Frontier-based asset discovery engine. `AssetCrawler` seeds from local inventory + connectors then recursively expands via DNS expander (A/CNAME/brute-force/MX), TLS expander (cert SANs → new hostnames), HTTP expander (page/JS link + API path extraction), VPN expander (port probing), and connector expander (internal support chain). **Accepts `scan_scope` parameter (external/internal/full) to control discovery strategy and IP filtering.** Returns populated `AssetGraph`. `get_scannable_hosts()` produces scope-filtered host_info list for pipeline. |
| `scanner/node_classifier.py` | Maps asset graph node types to ordered scan plans. `classify_node(node)` returns `ScanPlan` list of `{module, priority, target, port}` dicts. `to_host_info(node)` converts node to pipeline-compatible host_info dict. |
| `scanner/vendor_linker.py` | Evidence-based vendor dependency graph builder. `VendorLinker.link_vendors()` collects vendor evidence from graph nodes and connector assets, applies confidence weights (CMDB 1.0 → HTTP 0.5), materialises `VENDOR` nodes and `USES_VENDOR` edges. `build_vendor_summary(graph)` quick helper for pipeline reporting. |

### Discovery

| File | Purpose |
|---|---|
| `scanner/discovery.py` | Subdomain discovery: `ct_log_search()` (crt.sh CT logs → replaced by local inventory in offline mode), `resolve_subdomains()`, `dns_brute_force()` (88-word banking wordlist), `passive_dns_sources()`, `dns_record_mining()` (SPF/DMARC), `discover_ecosystem()` (CNAME chain → vendor classification), `classify_vendor_role()`. Detects CDN/WAF/cloud edges. ALLOW_PRIVATE_IPS flag skips SSRF check for internal scanning. |
| `scanner/dns_checks.py` | DNSSEC validation: CAA records, DMARC, DKIM, SPF strength checks. Returns structured dns security findings. |

### TLS & Certificates

| File | Purpose |
|---|---|
| `scanner/tls_scanner.py` | Real TLS handshake analysis via Python ssl/socket. `scan_single_host()`, `scan_hosts_batch()` (max_concurrent=5), `categorize_endpoint()` (web/api/legacy/internal/vpn), `fingerprint_waf_cdn()`, `check_server_cipher_preference()`. Extracts: cert chain, key info, TLS version, negotiated cipher, ALPN, SNI, consistency across multiple handshakes. |
| `scanner/cert_analyzer.py` | Deep X.509 analysis: chain ordering, weak algorithms (MD5/SHA1), key size validation (RSA 2048+, EC 256+), legacy curve detection, OCSP stapling, certificate transparency SCTs. |

### Application-Layer Scanning

| File | Purpose |
|---|---|
| `scanner/vpn_scanner.py` | VPN discovery and IKE fingerprinting. Probes: common VPN hostname prefixes, ports 443/4443/8443/10443/500/4500. Detects: GlobalProtect, Cisco AnyConnect, Pulse, Citrix, F5 APM. `discover_vpn_endpoints()`, `scan_vpn_endpoints_batch()` (max_concurrent=3). PNB-specific patterns target `*.pnb.bank.in`. `_local_inventory_vpn_search()` replaces Shodan lookups in offline mode. |
| `scanner/api_scanner.py` | API endpoint discovery: OAuth/.well-known, JWT algorithm detection (RS256/HS256 quantum risk), Swagger/OpenAPI, RBI Account Aggregator framework. `discover_api_endpoints()`, `scan_api_endpoints_batch()` (max_concurrent=4). |
| `scanner/http_security_scanner.py` | HTTP security headers: HSTS, CSP, X-Frame-Options, CORS, cookie flags. Probes for misconfigs (.env exposure, directory listings, Spring Actuator). `scan_http_security_batch()` (max_concurrent=5), `map_redirect_chain()`. |

### Scoring & Intelligence

| File | Purpose |
|---|---|
| `scanner/qms_engine.py` | Quantum Migration Score v3 (6-layer, 0-100). Layers: protocol security (TLS version), algorithm strength (cipher/cert), certificate lifecycle, cipher hygiene, crypto agility, PQC adoption. Endpoint-type weights: storage 1.5x, auth/payment 1.3x, cdn 0.6x. NIST/BIS/RBI research citations. |
| `scanner/qms_engine_v2_backup.py` | Legacy QMS v2 engine (backup, not active). |
| `scanner/risk_scorer.py` | Risk finding categorization. `score_current_security()`, `score_quantum_readiness()`. Separates current TLS hygiene from long-term quantum risk. Returns `List[RiskFinding]` with severity, category, remediation. |

### ML Model

| File | Purpose |
|---|---|
| `scanner/ml_model.py` | XGBoost quantum risk classifier. 12 features: `tls_version_score`, `key_size_normalized`, `cipher_strength`, `cert_validity_days`, `san_count`, `sig_algo_strength`, `header_security_score`, `misconfig_count`, `jwt_algo_risk`, `ike_dh_strength`, `pqc_readiness`, `dnssec_enabled`. Outputs: Critical/High/Medium/Low + probability + PQC label (Non-PQC Ready / PQC Ready / Fully Quantum Safe). SHAP explainability. Falls back to deterministic scoring if .joblib absent. `extract_features()`, `predict_risk()`, `get_model()`. |
| `scanner/ml_training.py` | Synthetic training data generator. 4 infra profiles: legacy, transitioning, modern, pqc_ready. `_compute_label()` mirrors QMS 6-layer scoring for ground truth. `generate_training_data()` → 10K samples with Gaussian noise. Target distribution: 15% Critical, 25% High, 35% Medium, 25% Low. |
| `scanner/train_model.py` | 5-step training pipeline: generate data → split 80/20 → StandardScaler → XGBoost (200 trees, depth 6, lr 0.1) → evaluate. Outputs: `models/quantum_risk_model.joblib`, `models/feature_scaler.joblib`, `models/training_report.json`. **Run directly** (not via `scanner` package import) to avoid __init__.py chain. |

### OSINT / Asset Inventory (Offline)

| File | Purpose |
|---|---|
| `scanner/osint_enrichment.py` | Offline OSINT bridge. All Shodan/Censys/URLScan functions replaced with wrappers calling `local_asset_inventory`. Backward-compatible function signatures preserved so pipeline code doesn't need changes. |
| `scanner/local_asset_inventory.py` | Reads from `config/asset_inventory.json`, `config/cert_inventory.json`, `config/internal_subdomains.json`. `load_asset_inventory()`, `get_assets_for_domain()`, `get_vpn_endpoints()`, `get_api_endpoints()`, `enrich_domain()` (async, used in pipeline), `check_inventory_health()`. Drop-in replacement for Shodan/Censys enrichment. |

### Reporting

| File | Purpose |
|---|---|
| `scanner/cbom_generator.py` | CycloneDX 1.5 CBOM generation from scan data. Components: TLS protocols, certificates, algorithms, vulnerabilities. Aligned to India NQM Feb 2026 mandate. Produces signed JSON CBOM. |
| `scanner/pdf_generator.py` | PDF reports via reportlab. Multi-page: executive summary, QMS score, risk matrix, endpoint details, compliance alignment, recommendations. |

---

## Backend — Internal System Connectors (`scanner/connectors/`)

All connectors extend `BaseConnector` from `__init__.py`. Each supports two modes: `api` (live query) and `file` (read exported JSON). Activated via `config/connectors.yaml`.

| File | Provider Support | What It Discovers |
|---|---|---|
| `scanner/connectors/__init__.py` | `ConnectorManager`, `BaseConnector`, `ZoneClassifier` | Orchestrates all connectors; deduplicates assets; classifies IPs into DMZ/Internal/Management zones. `discover_all()`, `health_check()`, `classify_zone()`. |
| `scanner/connectors/cmdb.py` | ServiceNow (Table API), BMC Remedy (REST), custom JSON | Configuration Items: servers, app servers, web servers with env/criticality/IP. Batches up to 200 CIs per request. |
| `scanner/connectors/dns_zone.py` | AXFR zone transfer, Infoblox WAPI, custom JSON | All DNS records (A, AAAA, CNAME, MX, SRV). TSIG auth support. Classifies service type from hostname patterns (api→api, vpn→vpn, db→database, etc.). |
| `scanner/connectors/api_gateway.py` | Kong Admin API, F5 iControl REST, Apigee Management API, custom JSON | API routes, upstream services, virtual servers, pool members, TLS certs managed by gateway. |
| `scanner/connectors/load_balancer.py` | F5 BIG-IP (iControl REST), HAProxy (Stats API), Nginx Plus API, Citrix ADC (NITRO API), custom JSON | Virtual IPs, backend pool members, SSL profiles, cipher configurations, TLS profile bindings. |
| `scanner/connectors/firewall.py` | Palo Alto (PAN-OS XML API / Panorama), Fortinet FortiGate (REST), Cisco ASA (REST), Check Point (Web API), custom JSON | NAT rules (exposed services), IKE gateways, IPSec tunnels, SSL decryption policies, VIP mappings. |
| `scanner/connectors/pki.py` | HashiCorp Vault (PKI engine), Microsoft AD CS, EJBCA (REST), local cert dirs, custom JSON | Certificates (serial, CN, SAN, key algo, key size, sig algo, expiry, is_ca). Parses PEM via cryptography library. |
| `scanner/connectors/siem.py` | Splunk (REST / oneshot search), Elasticsearch / OpenSearch, IBM QRadar (AQL), Microsoft Sentinel (KQL), custom JSON | Hosts observed in crypto-related events (TLS version, cipher, cert subjects, action=blocked). Highlights deprecated TLS/weak ciphers from log data. |
| `scanner/connectors/kubernetes.py` | Kubernetes API (native + python client), OpenShift Route API, custom JSON | Ingresses (TLS hosts + secrets), LoadBalancer/NodePort services, TLS secrets (parses cert metadata), HTTP-only ingresses flagged as misconfiguration. |

---

## Trained ML Model (`models/`)

| File | Purpose |
|---|---|
| `models/quantum_risk_model.joblib` | Trained XGBoost classifier (~1.6 MB). 96.15% accuracy, 0.95 macro F1. Do not edit manually — regenerate with `scanner/train_model.py`. |
| `models/feature_scaler.joblib` | StandardScaler fitted on training data. Must be applied before predictions. |
| `models/training_report.json` | Training metadata: accuracy, F1, confusion matrix, feature importances, hyperparameters, PQC label mapping. |

---

## Frontend — Entry & Routing (`src/`)

| File | Purpose |
|---|---|
| `src/main.jsx` | React app entry point. Wraps app in: LanguageProvider → BrowserRouter → AuthProvider. Mounts to `#root`. |
| `src/App.jsx` | All route definitions. Citizen portal: `/`, `/check/:bankId`, `/leaderboard`. Enterprise portal (protected): `/enterprise`, `/scan/:scanId`, `/results/:scanId`, `/ecosystem/:scanId`, `/reports`. Auth: `/login`, `/signup`. Info: `/pricing`, `/methodology`, `/api-docs`, `/responsible-scanning`. |
| `src/config.js` | Exports `API_BASE`: reads `VITE_API_BASE_URL` env or defaults to `http://127.0.0.1:8000`. Used by every page/component for API calls. |
| `src/tierConfig.js` | QMS tier definitions and helpers. `getTierFromQms()`, `getTierColor()`, `getTierDisplay()`, `getTierConfig()`, `fetchTierConfig()`. Tiers: Migration-Ready (80+), Moderate (60-79), Challenging (45-59), At-Risk (25-44), Critical (0-24). |

---

## Frontend — Pages (`src/pages/`)

| File | Purpose |
|---|---|
| `Landing.jsx` | Citizen portal homepage. Quick-scan targets include `pnb.bank.in`. Bank picker, scan form, feature highlights, regulatory urgency messaging. |
| `Scanning.jsx` | Real-time scan progress page. Connects to SSE stream (`/scan/{scanId}`), renders step-by-step pipeline progress, module status badges, live watcher count. |
| `Results.jsx` | Main results page (largest frontend file). Tab layout: Assessment (Classify, ML Risk, Analyze), Remediation (Recommend, Remediate), Intelligence (Predict, Simulate, Contagion), Governance (Comply, NQM, Innovate, Certify), Overview (Discovery, Inventory, Crypto, Alerts). **Shows scan scope badge (External/Internal/Full) and Network Zone Distribution panel (DMZ/Internal/External/Unknown counts).** Fetches ML risk from `/api/ml-risk/{scanId}` after scan loads. |
| `Dashboard.jsx` | Enterprise dashboard. Scan history, QMS trend chart, recent findings, asset count, threat level gauge. |
| `Enterprise.jsx` | Enterprise portal landing. Scan initiation, module selection (TLS/VPN/API/Headers/DNSSEC/Ecosystem), **scan scope selector (External/Internal/Full)**, scan mode selector. |
| `BankVerdict.jsx` | Single bank deep-dive. QMS score gauge, DEFCON threat level, findings by category, compliance status. |
| `Leaderboard.jsx` | All-banks ranking by QMS score. Tier distribution pie chart, industry stats, score trends. |
| `EcosystemGraph.jsx` | Interactive D3/force-directed vendor dependency graph. Nodes: bank asset + vendors. Edges: CNAME/API/CDN/payment relationships. |
| `Reports.jsx` | Report management. PDF export trigger, email delivery, scheduled scans, CBOM download. |
| `Settings.jsx` | Integration settings. Jira, Slack, Teams, SIEM configs. LLM set to Ollama (offline). Asset Inventory file paths. 8 internal system connectors panel (configure via `config/connectors.yaml`). |
| `ThreatIntelligence.jsx` | Threat intel dashboard. CVE tracker, algorithm deprecation timeline, PQC vendor readiness, HNDL risk by data category. |
| `Methodology.jsx` | QMS scoring methodology. 6-layer breakdown, data sources (internal: CMDB, DNS, API gateway, firewall; active: TLS, HTTP, DNS), NIST/BIS/RBI citations. |
| `Presentation.jsx` | Full-screen presentation mode. Target domain shown as `pnb.bank.in`. Clean layout for demo/board meetings. |
| `ApiDocs.jsx` | REST API reference. All endpoints documented with request/response formats, auth headers. |
| `Pricing.jsx` | Pricing tiers. |
| `ResponsibleScanning.jsx` | Ethics/policy page. Rate limits, scope disclosure, responsible disclosure. |
| `Login.jsx` | Login form. Uses local JWT auth (offline mode). OAuth disabled. |
| `Signup.jsx` | Registration form. Local account creation. OAuth disabled. |
| `CitizenHome.jsx` | Citizen portal entry. Bank quick-check, scan form, results preview cards. |

---

## Frontend — Components (`src/components/`)

| File | Purpose |
|---|---|
| `Layout.jsx` | Citizen portal layout wrapper: Header + `<Outlet>` + Footer. |
| `EnterpriseLayout.jsx` | Enterprise layout: EnterpriseSidebar + main content area + `<Outlet>`. |
| `Header.jsx` | Top navigation: CryptoPulse logo, nav links, language toggle, auth user menu. |
| `EnterpriseSidebar.jsx` | Left sidebar navigation for enterprise portal: Dashboard, New Scan, Results, Ecosystem, Reports, Settings links. |
| `LanguageToggle.jsx` | EN/HI toggle button using LanguageContext. |
| `AssetOverview.jsx` | Visualises discovered assets: endpoint count by type, service distribution, vendor count. |
| `MLRiskDashboard.jsx` | ML risk assessment display. PQC Label badge (Non-PQC Ready / PQC Ready / Fully Quantum Safe), risk probability pie chart, SHAP feature importance bar chart, risk factors panel, recommendations panel, vendor dependency panel, NIST standards alignment footer. Used in Results.jsx ML Risk subtab. |
| `QuantumRiskPredictor.jsx` | Rule-based quantum risk predictor (pre-ML component). Timeline sliders, scenario modeling. Used in Results.jsx Predict subtab. |
| `ThreatAssistant.jsx` | Floating chatbot. Ollama-backed LLM analyst. Quick actions: Executive Summary, RBI Compliance, HNDL Attack, Migration Plan, Root Cause, Attack Simulation. Shows "Ollama (Local) · AI Security Analyst". Auto-opens and analyzes when scan completes. |
| `RemediationTimeline.jsx` | Gantt-style remediation roadmap. Phase 1 (Quick wins: HSTS, headers), Phase 2 (TLS upgrade), Phase 3 (PQC migration). Drag-able milestones by tier. |
| `ComplianceDashboard.jsx` | Regulatory compliance tracker. RBI circular status, NIST FIPS 203/204/205 adoption, India NQM 2026 deadline countdown. |
| `CBOMAttestation.jsx` | CBOM signing/verification UI. Download CBOM JSON, sign with certificate, verify authenticity against public key. |
| `QuantumSimulation.jsx` | Interactive CRQC timeline visualization. Mosca's inequality, algorithm deprecation curve, PQC adoption race chart. |
| `HNDLSimulator.jsx` | Harvest-Now-Decrypt-Later risk calculator. Input: data sensitivity, quantum timeline. Output: risk score, financial exposure in ₹ crore. Default domain `pnb.bank.in`. |
| `IndiaNQMTracker.jsx` | India National Quantum Mission tracker. Regulation roadmap, compliance checklist, deadline warnings, ministry citations. |
| `ContagionAnalysis.jsx` | Systemic risk / vendor contagion. If vendor X is quantum-compromised, how many banks are at risk. Default domain `pnb.bank.in`. Force-directed contagion graph. |
| `EmergingTechDashboard.jsx` | Emerging crypto tech adoption rates. PQC, CBOM, DNS-over-HTTPS, mTLS prevalence. Sector comparison charts. |
| `PQCConfigGenerator.jsx` | Config snippet generator. Outputs hybrid TLS configs (X25519MLKEM768), nginx/Apache/OpenSSL snippets, IKE/IPSec profiles with ML-KEM. |

---

## Frontend — Contexts & i18n (`src/contexts/`, `src/i18n/`)

| File | Purpose |
|---|---|
| `src/contexts/AuthContext.jsx` | React auth context. `useAuth()` hook exposes: `user`, `session`, `loading`, `configured`, `signIn()`, `signUp()`, `signOut()`. Calls `src/lib/api.js` for local JWT endpoints. OAuth methods throw "not available in offline mode". `RequireAuth` component redirects unauthenticated users to `/login`. |
| `src/i18n/LanguageContext.jsx` | Language provider. `useLanguage()` hook provides `t(key)` translation, `language` state, `setLanguage()`. Defaults to EN, persists to localStorage. |
| `src/i18n/en.json` | English translation strings (nav, auth, scan, results, compliance labels). |
| `src/i18n/hi.json` | Hindi translation strings (same key structure). |

---

## Frontend — Library (`src/lib/`)

| File | Purpose |
|---|---|
| `src/lib/api.js` | Central API client. Token management via localStorage. `apiFetch()` wrapper adds `Authorization: Bearer` header. Auth: `register()`, `login()`, `logout()`, `getMe()`. ML: `getMLRisk()`, `getMLModelInfo()`, `getMLFeatures()`. Vendor: `getVendorDependencies()`, `getInventoryHealth()`. Scan: `startScan()`, `getResults()`, `generatePDF()`. |
| `src/lib/supabase.js` | Legacy Supabase stub. Returns `null` client and `isSupabaseConfigured() → true` (always configured in offline mode). Kept for backward compatibility. |
| `src/lib/bankLogos.js` | Maps bank IDs to logo image paths. |

---

## Domain Names in Use

All PNB-specific references use **`pnb.bank.in`** (not `pnb.co.in` or `pnbindia.in`).

Locations where `pnb.bank.in` appears:
- `config/connectors.yaml` — DNS zones, internal service URLs
- `scanner/vpn_scanner.py` — PNB-specific VPN hostname patterns
- `src/pages/Landing.jsx` — Quick target list + scan CTA
- `src/pages/Presentation.jsx` — Demo target domain
- `src/components/HNDLSimulator.jsx` — Default domain fallback
- `src/components/ContagionAnalysis.jsx` — Default domain fallback

---

## API Endpoints (main.py)

| Group | Key Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Scan | `POST /api/scan/start` (accepts `scan_scope`: external/internal/full), `GET /scan/{scanId}` (SSE), `GET /api/results/{scanId}`, `GET /api/scan/modules`, `GET /api/scan/scopes` |
| ML | `GET /api/ml-risk/{scanId}`, `GET /api/ml-model/info`, `GET /api/ml-model/features/{scanId}` |
| Inventory | `GET /api/inventory/health`, `GET /api/inventory/vendors/{scanId}` |
| Connectors | `GET /api/connectors/health`, `GET /api/connectors/discover`, `GET /api/connectors/discover/{name}`, `GET /api/connectors/zones/{ip}` |
| Reports | `GET /api/cbom/{scanId}`, `GET /api/pdf/{scanId}`, `POST /api/cbom/{scanId}/attest` |
| Banks | `GET /api/banks`, `GET /api/banks/{bankId}`, `GET /api/leaderboard` |
| Integrations | `POST /api/settings/integrations`, `POST /api/jira/create-ticket`, `POST /api/notify/slack` |
| LLM | `POST /api/chat`, `POST /api/generate/roadmap`, `POST /api/generate/executive-brief` |

---

## Environment Variables

| Variable | Purpose | Default |
|---|---|---|
| `OLLAMA_BASE_URL` | Local LLM server | `http://localhost:11434` |
| `JWT_SECRET_KEY` | Token signing secret | *(required)* |
| `SQLITE_DB_PATH` | Database file path | `./data/cryptopulse.db` |
| `REDIS_URL` | Celery broker | `redis://localhost:6379/0` |
| `ALLOW_PRIVATE_IPS` | Enable internal IP scanning | `false` |
| `SCAN_CACHE_TTL` | CT log cache TTL (seconds) | `3600` |
| `CMDB_USERNAME` | CMDB connector auth | — |
| `API_GATEWAY_KEY` | API gateway connector key | — |
| `LB_USERNAME` / `LB_PASSWORD` | Load balancer connector auth | — |
| `FIREWALL_API_KEY` | Firewall connector key | — |
| `VAULT_TOKEN` | PKI/Vault connector token | — |
| `SIEM_TOKEN` | SIEM connector token | — |
| `K8S_TOKEN` | Kubernetes connector token | — |

---

## Offline Mode Summary

CryptoPulse runs fully air-gapped. Every external dependency is replaced:

| Removed | Replaced With |
|---|---|
| Shodan API | `scanner/local_asset_inventory.py` + connectors |
| Censys API | `config/cert_inventory.json` + PKI connector |
| URLScan.io | Local HTTP security scanning |
| crt.sh CT logs | `config/internal_subdomains.json` + DNS connector |
| Supabase DB | `db/local_db.py` (SQLite) |
| Supabase Auth | `db/auth.py` (local JWT) |
| OpenAI / Gemini | Ollama (local LLM) |

---

*Last updated: 2026-04-08 — added scan_scope (external/internal/full) to pipeline, crawler, API, Enterprise UI, Results page; added zone-grouped results display; added /api/scan/scopes endpoint*
