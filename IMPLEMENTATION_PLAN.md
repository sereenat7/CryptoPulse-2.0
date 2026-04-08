# CryptoPulse Scanner — Implementation Plan

## Problem Statement

The application is hosted on **one single server** inside the bank's network. It must support **two scanning modes**:

1. **Public-facing (External)** — Scan all internet-exposed assets of a domain
2. **Internal (Non-public-facing)** — Scan all internal systems that support those public-facing applications

Building both modes = extra marks.

---

## Architecture Overview (Single Server)

```
┌──────────────────────────────────────────────────────────────┐
│                   PNB Bank Network — Single Server           │
│                                                              │
│  ┌─────────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐  │
│  │ React UI    │  │ FastAPI  │  │ Celery  │  │ Redis    │  │
│  │ (Vite)      │  │ Backend  │  │ Worker  │  │ Broker   │  │
│  │ Port 5173   │  │ Port 8000│  │         │  │ Port 6379│  │
│  └──────┬──────┘  └────┬─────┘  └────┬────┘  └──────────┘  │
│         │              │             │                       │
│         └──────────────┼─────────────┘                       │
│                        │                                     │
│              ┌─────────▼──────────┐                          │
│              │   Scanner Engine   │                          │
│              │                    │                          │
│              │  ┌──────────────┐  │     ┌─────────────────┐  │
│              │  │ EXTERNAL     │  │────▶│ Internet-facing │  │
│              │  │ Pipeline     │  │     │ pnb.bank.in:443 │  │
│              │  └──────────────┘  │     │ api.pnb.bank.in │  │
│              │                    │     │ vpn.pnb.bank.in │  │
│              │  ┌──────────────┐  │     └─────────────────┘  │
│              │  │ INTERNAL     │  │                          │
│              │  │ Pipeline     │──│──┐                       │
│              │  └──────────────┘  │  │  ┌─────────────────┐  │
│              └────────────────────┘  ├─▶│ CMDB            │  │
│                                      ├─▶│ DNS Zones       │  │
│              ┌────────────────────┐   ├─▶│ Load Balancers  │  │
│              │  Connectors        │   ├─▶│ Firewalls       │  │
│              │  (8 internal       │───├─▶│ API Gateways    │  │
│              │   system bridges)  │   ├─▶│ PKI / Vault     │  │
│              └────────────────────┘   ├─▶│ SIEM            │  │
│                                      └─▶│ Kubernetes      │  │
│              ┌────────────────────┐      └─────────────────┘  │
│              │  Ollama LLM        │                          │
│              │  SQLite DB         │                          │
│              │  Models (.joblib)  │                          │
│              └────────────────────┘                          │
└──────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Scan Mode Selection (Frontend + API)

**Files:** `src/pages/Enterprise.jsx`, `main.py`, `scanner/pipeline.py`

| Step | What to do | File |
|---|---|---|
| 1.1 | Add **Scan Scope** selector in Enterprise.jsx: `"External"`, `"Internal"`, `"Full (Both)"` | `src/pages/Enterprise.jsx` |
| 1.2 | Update `POST /api/scan/start` to include `scan_scope` | `main.py` |
| 1.3 | Pass `scan_scope` through to `ScanPipeline` | `scanner/pipeline.py` |
| 1.4 | Set `ALLOW_PRIVATE_IPS` dynamically based on scope | `scanner/pipeline.py` |

---

## Phase 2: External Scanning Pipeline (Public-Facing Assets)

**Goal:** Scan all internet-exposed assets of `pnb.bank.in`

| Step | What to do | File |
|---|---|---|
| 2.1 | DNS Discovery — subdomains via brute-force, CNAME chains, MX/SPF/DMARC | `scanner/discovery.py`, `scanner/crawler.py` |
| 2.2 | Certificate SAN Expansion — connect 443, extract SANs | `scanner/tls_scanner.py`, `scanner/crawler.py` |
| 2.3 | TLS Handshake Analysis — version, cipher, cert chain, key algo, OCSP, ALPN | `scanner/tls_scanner.py` |
| 2.4 | HTTP Security Headers — HSTS, CSP, cookies, misconfigs | `scanner/http_security_scanner.py` |
| 2.5 | API Endpoint Discovery — OAuth, Swagger, JWT algo, RBI AA | `scanner/api_scanner.py` |
| 2.6 | VPN Endpoint Discovery — probe VPN ports, fingerprint | `scanner/vpn_scanner.py` |
| 2.7 | DNSSEC/CAA/DMARC Validation | `scanner/dns_checks.py` |
| 2.8 | Vendor Detection — CNAME chains, CSP parsing | `scanner/discovery.py`, `scanner/vendor_linker.py` |

---

## Phase 3: Internal Scanning Pipeline (Supporting Systems)

**Goal:** Discover and scan all internal systems supporting public-facing apps

| Step | What to do | File |
|---|---|---|
| 3.1 | CMDB Discovery — production CIs related to public apps | `scanner/connectors/cmdb.py` |
| 3.2 | DNS Zone Transfer — full internal zone | `scanner/connectors/dns_zone.py` |
| 3.3 | Load Balancer Backend Discovery — VIPs → pool members | `scanner/connectors/load_balancer.py` |
| 3.4 | API Gateway Upstream Discovery — routes → internal services | `scanner/connectors/api_gateway.py` |
| 3.5 | Firewall Rule Mining — NAT rules, IKE gateways, IPSec | `scanner/connectors/firewall.py` |
| 3.6 | PKI Certificate Inventory — all internal certs | `scanner/connectors/pki.py` |
| 3.7 | SIEM Log Analysis — deprecated TLS/weak ciphers in logs | `scanner/connectors/siem.py` |
| 3.8 | Kubernetes Ingress/Service Discovery | `scanner/connectors/kubernetes.py` |
| 3.9 | Internal TLS Scanning — probe internal hosts | `scanner/tls_scanner.py` |
| 3.10 | Zone Classification — DMZ / Internal / Management | `scanner/connectors/__init__.py` |

---

## Phase 4: Linking External <-> Internal ("Full" Mode)

| Step | What to do | File |
|---|---|---|
| 4.1 | Public->Internal Tracing via BACKED_BY edges | `scanner/crawler.py`, `scanner/asset_graph.py` |
| 4.2 | Asset Graph Enhancement — LB pools, API upstreams, K8s | `scanner/vendor_linker.py`, `scanner/crawler.py` |
| 4.3 | Cross-zone Risk Inheritance — internal weakness propagates to public | `scanner/qms_engine.py` |
| 4.4 | Ecosystem Graph Visualization | `src/pages/EcosystemGraph.jsx` |

---

## Phase 5: Results & Reporting Enhancement

| Step | What to do | File |
|---|---|---|
| 5.1 | Zone-grouped results display | `src/pages/Results.jsx` |
| 5.2 | Dependency chain view (public → internal) | `src/pages/Results.jsx` |
| 5.3 | PDF report — Internal + Cross-Zone sections | `scanner/pdf_generator.py` |
| 5.4 | CBOM — include internal crypto components | `scanner/cbom_generator.py` |
| 5.5 | Coverage statement (external + internal counts) | `scanner/pipeline.py` |

---

## Key Files to Modify (Priority Order)

| Priority | File | Changes |
|---|---|---|
| P0 | `scanner/pipeline.py` | Add `scan_scope`, dual-mode pipeline |
| P0 | `main.py` | Update `/api/scan/start` to accept `scan_scope` |
| P0 | `src/pages/Enterprise.jsx` | Scan scope selector UI |
| P1 | `scanner/crawler.py` | Scope-aware discovery |
| P1 | `scanner/connectors/__init__.py` | Richer zone metadata |
| P1 | `scanner/asset_graph.py` | Enhanced BACKED_BY edges |
| P2 | `scanner/qms_engine.py` | Cross-zone risk inheritance |
| P2 | `scanner/risk_scorer.py` | Internal-specific findings |
| P2 | `src/pages/Results.jsx` | Zone-grouped display |
| P2 | `scanner/pdf_generator.py` | Internal assessment section |
| P3 | `src/pages/EcosystemGraph.jsx` | Dependency visualization |
| P3 | `scanner/cbom_generator.py` | Internal crypto in CBOM |

---

## Estimated Effort

| Phase | Effort | Description |
|---|---|---|
| Phase 1 | 2-3 hours | Scan scope selection (UI + API + pipeline) |
| Phase 2 | 1-2 hours | External pipeline verification |
| Phase 3 | 4-5 hours | Internal scanning via connectors |
| Phase 4 | 3-4 hours | Linking external <-> internal |
| Phase 5 | 3-4 hours | Results, PDF, CBOM |
| **Total** | **~13-18 hours** | |

---

*Created: 2026-04-08*
