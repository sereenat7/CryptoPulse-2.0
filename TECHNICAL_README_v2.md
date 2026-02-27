# CryptoPulse
## Quantum Migration Readiness Intelligence Platform for Indian Banking
### Technical Reference Document — v2.0

---

## ⚡ 30-Second Judge Summary

**The gap no one talks about:**
SSL Labs tells you if Bank X is secure *today*.
CryptoPulse tells you three things nobody else measures:

1. **How difficult** will Bank X's quantum migration actually be? (Quantum Migration Score)
2. **When** does Bank X's *specific* data enter HNDL risk? (Confidentiality Horizon)
3. **Which third-party vendor** connected to Bank X is the real weakest link — and how many other banks share that same vulnerability? (Ecosystem Cryptographic Risk Graph)

**Category:** This is not a vulnerability scanner. It is a migration feasibility and cryptographic supply chain intelligence engine — the first one built specifically for the Indian banking and payments ecosystem.

---

## Table of Contents
1. [The Problem — With Evidence](#1-the-problem--with-evidence)
2. [What Makes This Architecturally Different](#2-what-makes-this-architecturally-different)
3. [System Architecture](#3-system-architecture)
4. [Layer 1 — Bank Scanning & QMS](#4-layer-1--bank-scanning--qms)
5. [Layer 2 — Ecosystem Cryptographic Risk Graph](#5-layer-2--ecosystem-cryptographic-risk-graph)
6. [Confidentiality Horizon Classification](#6-confidentiality-horizon-classification)
7. [Zero Trust Integration](#7-zero-trust-integration)
8. [CBOM Output Schema](#8-cbom-output-schema)
9. [Technical Stack](#9-technical-stack)
10. [Regulatory Compliance Matrix](#10-regulatory-compliance-matrix)
11. [Internal Agent Design Spec](#11-internal-agent-design-spec)
12. [Validated Research Backing](#12-validated-research-backing)
13. [Roadmap](#13-roadmap)

---

## 1. The Problem — With Evidence

### 1.1 The Quantum Timeline Is Binding

NIST finalized three post-quantum cryptography standards in August 2024:
- **FIPS 203** — ML-KEM (CRYSTALS-Kyber): Key encapsulation
- **FIPS 204** — ML-DSA (CRYSTALS-Dilithium): Digital signatures
- **FIPS 205** — SLH-DSA (SPHINCS+): Hash-based signatures
- **SP 800-208** — LMS/XMSS: Stateful hash-based schemes for firmware/code signing

NIST IR 8547 sets the deprecation deadline for RSA/ECC at 112-bit security level: **January 1, 2031.** All Indian banking signatures using RSA-2048 become legally questionable at that horizon.

Quantum computing timelines from leading research institutions estimate a 50% probability of a Cryptographically Relevant Quantum Computer (CRQC) by **2030–2034.** Expert panels at Davos 2025 placed the median estimate at 2031.

**Migration does not happen overnight.** According to the NIST NCCoE preliminary practice guide (SP 1800-38C), full PQC migration across complex institutional infrastructure takes **10 to 15 years minimum.** The SHA-1 deprecation — a far simpler cryptographic transition — took over a decade. We are in 2026. The arithmetic is unforgiving.

### 1.2 India's Specific Exposure is Documented and Severe

- **ISB Report "Quantum Resilient Banking" (2025):** Indian BFSI sector scores an average **2.4 out of 5** on quantum readiness. 57.5% of CISOs/CTOs surveyed believe quantum computing will be a significant threat within three years.
- **RBIH Whitepaper "Securing the Indian Banking Sector in the Age of Quantum Computing":** Notes that India's rapid digitisation of financial services — including UPI handling over 15 billion transactions per month as of 2025 — creates an attack surface of extraordinary scale.
- **India National Plan for Quantum-Safe Security (February 2026):** Mandates cryptographic inventories, tiered certification, and mandatory CBOM in government and critical infrastructure procurement. Banking falls within critical infrastructure scope.
- **National Quantum Mission:** ₹6,003 crore approved (April 2023), running through 2031. Signal: India's government has formally acknowledged the quantum threat horizon.
- **HDFC Bank (2025):** CISO publicly disclosed a "PQC Three-Pillar Framework" including a Crypto BOM exercise. HDFC invested in QNu Labs in September 2025 — the first major Indian bank to back indigenous quantum-security infrastructure.

### 1.3 Harvest-Now-Decrypt-Later is Active Today

HNDL is not a future threat. It is a present-tense collection operation.

India's RBI mandates:
- Loan agreement digital signatures: retained **15–20 years** (RBI/Income Tax)
- KYC documents: retained **10 years** (PMLA)
- Transaction records: retained **7–10 years**

A loan agreement digitally signed with RSA-2048 in 2026 must be legally verifiable in 2041–2046. A CRQC in 2032 could retroactively forge that signature, nullifying its legal standing. The encrypted transaction data being collected today will be decryptable before those retention windows close.

As Help Net Security reported in February 2026: *"Attackers are already collecting encrypted material, even if they cannot decrypt it yet. Once quantum computers become powerful enough, captured traffic could be decrypted retroactively, exposing years of business records."*

### 1.4 The Ecosystem Problem Nobody Has Solved

When HDFC processes a UPI transaction, HDFC's servers are not the only cryptographic participants. A typical UPI transaction traverses:

```
User App → PSP/TPAP (PhonePe/GPay) → Bank's Core API → NPCI UPI Switch
→ KYC/CKYC Provider → SMS OTP Gateway → Fraud Detection Engine
→ CDN/Load Balancer → Beneficiary Bank → Settlement Layer
```

**Each connection point uses cryptography. Each cryptographic link is only as strong as its weakest negotiation.**

HDFC could achieve a QMS of 95. But if MSG91 (an OTP gateway used by six major Indian banks) negotiates RSA-2048 over TLS 1.2, a post-quantum adversary doesn't attack HDFC directly — they harvest the OTP channel. They don't need the vault. They steal the key from the locksmith.

Critically: banks cannot migrate alone — every vendor touching sensitive data must support PQC, and vendor risk management will need complete re-evaluation.

Implementations today are often in the hands of third-party suppliers, and to add to the complexity, existing programs such as "move to cloud" or "zero trust" implementations will be impacting several elements simultaneously.

**Nobody — not banks, not RBI, not any existing scanner — has built a tool to map and score this ecosystem-level cryptographic exposure. CryptoPulse does.**

---

## 2. What Makes This Architecturally Different

| Capability | SSL Labs | Qualys SSLTest | Traditional CLM | CryptoPulse |
|------------|----------|----------------|-----------------|-------------|
| Current TLS grade | ✅ | ✅ | ❌ | ✅ |
| PQC detection | ❌ | ❌ | ❌ | ✅ |
| Migration complexity score | ❌ | ❌ | ❌ | ✅ |
| CBOM generation | ❌ | ❌ | Partial | ✅ Full CycloneDX |
| HNDL horizon timing | ❌ | ❌ | ❌ | ✅ |
| Third-party ecosystem scan | ❌ | ❌ | ❌ | ✅ |
| Ecosystem Crypto Risk Graph | ❌ | ❌ | ❌ | ✅ |
| Zero Trust crypto signal | ❌ | ❌ | ❌ | ✅ |
| India-specific (RBI/NPCI) | ❌ | ❌ | ❌ | ✅ |
| Regulatory output (NQM/RBI) | ❌ | ❌ | ❌ | ✅ |

---

## 3. System Architecture

```
╔══════════════════════════════════════════════════════════════════╗
║                     CryptoPulse Platform v2                      ║
╠══════════════════════════════════════════════════════════════════╣
║                                                                  ║
║  INPUT LAYER                                                     ║
║  ┌────────────────────────────────────────────────────────────┐  ║
║  │  Target: Bank domain / IP / CIDR / API endpoint           │  ║
║  └────────────────────────────────────────────────────────────┘  ║
║                            │                                     ║
║         ┌──────────────────┴──────────────────┐                  ║
║         ▼                                     ▼                  ║
║  ┌──────────────────┐              ┌──────────────────────────┐  ║
║  │  LAYER 1:        │              │  LAYER 2:                │  ║
║  │  BANK SCANNER    │              │  ECOSYSTEM MAPPER        │  ║
║  │                  │              │                          │  ║
║  │  • TLS Inspector │              │  • CT Log Harvester      │  ║
║  │  • Cert Chain    │              │  • Third-party DNS       │  ║
║  │  • API Probe     │              │  • RBI PA Registry       │  ║
║  │  • Cipher Enum   │              │  • Public NPCI Members   │  ║
║  │  • PQC Detector  │              │  • OTP/KYC/CDN Scan      │  ║
║  └──────────┬───────┘              └────────────┬─────────────┘  ║
║             │                                   │                ║
║             └──────────────┬────────────────────┘                ║
║                            ▼                                     ║
║  ANALYSIS ENGINE                                                 ║
║  ┌────────────────────────────────────────────────────────────┐  ║
║  │  Algorithm Classifier  │  Agility Probe  │  Horizon Timer  │  ║
║  └─────────────────────────────────────────────────────────── ┘  ║
║                            │                                     ║
║                            ▼                                     ║
║  SCORING LAYER                                                   ║
║  ┌────────────────────────────────────────────────────────────┐  ║
║  │  QMS Engine (Bank)  │  Ecosystem QMS  │  HNDL Risk Score  │  ║
║  └────────────────────────────────────────────────────────────┘  ║
║                            │                                     ║
║                            ▼                                     ║
║  OUTPUT LAYER                                                    ║
║  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   ║
║  │  CBOM        │  │  PDF Report  │  │  Ecosystem Risk      │   ║
║  │  (CycloneDX) │  │  (Exec+Tech) │  │  Graph (JSON/Visual) │   ║
║  └──────────────┘  └──────────────┘  └──────────────────────┘   ║
║                                                                  ║
║  ── ── ── ── ── ── FUTURE MODULE ── ── ── ── ── ── ── ──        ║
║  ┌────────────────────────────────────────────────────────────┐  ║
║  │  Internal Agent (Pluggable, Read-Only)                     │  ║
║  │  OpenSSL versions • inter-service TLS • HSM config        │  ║
║  └────────────────────────────────────────────────────────────┘  ║
╚══════════════════════════════════════════════════════════════════╝
```

---

## 4. Layer 1 — Bank Scanning & QMS

### QMS: Quantum Migration Score

The QMS is a composite 0–100 score. It does not measure whether a bank *is* quantum safe. It measures **how hard and how long migration will be.** Higher = easier migration. Lower = more costly, more time, more risk.

### Scoring Dimensions

| Dimension | Weight | What We Measure | Why It Matters |
|-----------|--------|----------------|----------------|
| TLS Version Coverage | 20% | % endpoints on TLS 1.3 vs 1.2 | TLS 1.3 supports hybrid PQC handshake (X25519+ML-KEM). TLS 1.2 does not. Banks still on 1.2 need protocol-level infrastructure changes before PQC is even possible. |
| Algorithm Distribution | 25% | RSA vs ECC split; key sizes | ECC (P-256/384) is closer to PQC library families. RSA-dominant banks have harder migration. RSA-1024 found = immediate critical flag. |
| Certificate Rotation Velocity | 15% | Avg cert validity window | 90-day cert cycles = crypto-agile culture. 2-year certs = rigid infrastructure. Short rotation ≈ faster PQC adoption. |
| Crypto Agility Signal | 20% | OpenSSL version, cipher breadth, deprecated ciphers (RC4, 3DES, SHA-1) | Broad cipher support = modular design. Banks that can swap ciphers today can adopt ML-KEM tomorrow. |
| Vendor Diversity Risk | 10% | Count of distinct CAs, CDNs, ASNs | Each unique vendor is a separate migration negotiation. 8 vendors = 8 coordination tracks. |
| PQC Presence Bonus | 10% | Any ML-KEM/hybrid TLS detected in handshake | Banks already testing hybrid PQC get forward-looking credit. Signals executive commitment. |

### QMS Formula

```
QMS = (TLSv × 0.20) + (AlgoScore × 0.25) + (RotationScore × 0.15)
    + (AgilityScore × 0.20) + (VendorScore × 0.10) + (PQCBonus × 0.10)
```

### QMS Band Classification

| Score | Band | Migration Projection | Regulatory Risk |
|-------|------|---------------------|-----------------|
| 80–100 | 🟢 Migration-Ready | 6–12 months with hybrid PQC pilot | Low — NQM/RBI compliant pathway |
| 60–79 | 🟡 Migration-Possible | 1–2 years | Moderate — Begin inventory now |
| 40–59 | 🟠 Migration-Challenging | 2–4 years, vendor coordination required | High — NIST 2031 deadline at risk |
| 20–39 | 🔴 Migration-At-Risk | 4+ years, infrastructure overhaul | Critical — HNDL exposure widening |
| 0–19 | ⛔ CRITICAL | Emergency response warranted | Systemic — Data already being harvested |

### Worked Example — Two Indian Banks, Same Vulnerability Status

| Metric | Bank A (e.g., newer private bank) | Bank B (e.g., legacy PSU bank) |
|--------|----------------------------------|-------------------------------|
| TLS 1.3 on public APIs | 85% | 22% |
| Algorithm mix | 60% ECC, 40% RSA-2048 | 10% ECC, 90% RSA-2048 |
| Avg certificate validity | 90 days | 2 years |
| Deprecated ciphers detected | None | 3DES on 4 endpoints |
| Vendor count (CAs + CDNs) | 2 | 9 |
| PQC hybrid detected | Yes (1 endpoint) | No |
| **QMS** | **74 — Migration-Possible** | **24 — Migration-At-Risk** |

Both banks fail a classical quantum-safety audit. But Bank A migrates in 18 months. Bank B needs 4+ years and significant infrastructure investment. **That is the intelligence gap CryptoPulse fills.**

### Scanning Modules

**Module 1 — TLS Handshake Deep Inspector**
Initiates separate TLS 1.2 and TLS 1.3 connections. Records negotiated cipher suites per version. Detects hybrid PQC extensions in ClientHello. Flags TLS 1.0/1.1 (critical) and NULL/RC4/3DES (critical). Runs 3 connection attempts per endpoint to detect load balancer variance in cipher negotiation.

**Module 2 — Certificate Chain Analyzer**
Full chain parsing from leaf to root. Extracts algorithm OID, key size, validity period, SANs, CA identity, OCSP/CRL configuration, CT log presence. Maps to NIST SP 800-57 Part 1 security strength table (RSA-2048 = 112 bits = NIST deprecation target by 2031 per IR 8547). Estimates rotation frequency from Not-After windows.

**Module 3 — API Endpoint Crypto Probe**
HTTP/2 and HTTP/1.1 negotiation. HSTS presence and enforcement. HTTPS redirect behavior. CDN/WAF fingerprinting (Cloudflare, Akamai, F5 — each has known PQC roadmap status, factored into vendor diversity score).

**Module 4 — Algorithm Footprint Mapper**
Aggregates all findings across subdomain discovery results. Builds per-domain algorithm inventory. Groups: "RSA-2048 found on 47 of 62 endpoints" → migration blast radius estimate. Identifies inconsistencies: some endpoints TLS 1.3, others TLS 1.2 → infrastructure fragmentation signal.

---

## 5. Layer 2 — Ecosystem Cryptographic Risk Graph

This is the architectural layer no competing tool has. It operationalizes the most important insight from practitioner research: **the bank is only as quantum-safe as its weakest third-party integration.**

### The UPI Ecosystem Attack Surface

A single UPI payment at HDFC Bank cryptographically touches:

```
PhonePe/GPay App
       ↓ TLS to PSP API
Payment Service Provider (PSP)
       ↓ mTLS to Bank Core
HDFC Bank Core Banking API
       ↓ TLS to NPCI
NPCI UPI Switch (central settlement)
       ↓ API to KYC
CKYC / IDfy / Digio (KYC Provider)
       ↓ API to OTP
MSG91 / Twilio / Kaleyra (SMS OTP Gateway)
       ↓ API to Fraud Engine
SAS / FICO / Perfios (Fraud Detection)
       ↓ via CDN
Cloudflare / Akamai / F5 (Edge/CDN)
       ↓ Flows to
Beneficiary Bank + Settlement Layer
```

NPCI's 2025 UPI API Security Guidelines (OC-215A) mandate TLS 1.3+ and AES-256 for payment data — but these cover the UPI application layer, not the cryptographic key exchange algorithm strength underneath. RSA-2048 key exchange under TLS 1.3 is technically compliant with NPCI's current guidelines yet remains quantum-vulnerable. **This regulatory gap is exactly where our tool operates.**

### How Ecosystem Mapping Works

**Step 1 — Third-party graph construction (from public sources)**
- RBI-registered Payment Aggregators list (public, updated quarterly)
- NPCI member bank list (public)
- Annual report technology partner disclosures (HDFC, ICICI, SBI, Axis)
- SSL/TLS certificate subjectAltNames of known bank API domains
- Certificate Transparency logs (crt.sh) — all certificates issued are public record

**Step 2 — Active TLS probing of third-party public endpoints**
The same scanning modules used on bank endpoints are run against documented third-party API endpoints. No bank access required. All scans are against publicly accessible endpoints.

**Step 3 — Ecosystem QMS calculation**

```
Ecosystem QMS = Weighted average of:
  - Bank QMS (internal, 40% weight)
  - Critical path vendor QMS scores (60% weight, weighted by transaction criticality)

Critical path vendors:
  - Settlement (NPCI) — highest weight
  - KYC providers — high weight
  - OTP gateways — high weight (authentication chain)
  - Fraud engines — medium weight
  - CDN/WAF — medium weight
```

**Step 4 — Cross-bank concentration risk identification**

If OTP Gateway Y scores QMS 18 (Critical), and 6 Indian banks use this same gateway, the output is:

> **⛔ SYSTEMIC RISK IDENTIFIED**
> Vendor: [OTP Gateway Y]
> QMS: 18 — CRITICAL
> Affected institutions: 6 Indian scheduled commercial banks
> Exposure: Authentication OTP channel for combined estimated 340M customers
> HNDL window: Open now. RSA-2048 TLS 1.2 on authentication endpoint.
> **This is not a single-bank vulnerability. This is a systemic vulnerability in India's payments infrastructure.**

This output — the identification of shared, cross-institutional cryptographic risk via third parties — is something the RBI, NPCI, and CERT-In cannot currently produce from their existing tooling. CryptoPulse produces it automatically.

### Ecosystem Risk Graph Schema

```json
{
  "targetBank": "api.hdfc.com",
  "bankQMS": 74,
  "ecosystemQMS": 39,
  "ecosystemDelta": -35,
  "ecosystemNote": "Bank's QMS overstates true quantum readiness by 35 points when third-party integrations are included.",
  "criticalVendors": [
    {
      "name": "OTP-Gateway-X",
      "role": "SMS OTP for authentication",
      "sharedWithBanks": 6,
      "endpoint": "api.sms-gateway-x.com",
      "tlsVersion": "1.2",
      "algorithm": "RSA-2048",
      "vendorQMS": 18,
      "hndlRisk": "CRITICAL",
      "dataType": "Authentication OTP tokens",
      "migrationUrgency": "IMMEDIATE"
    },
    {
      "name": "KYC-Provider-Y",
      "role": "CKYC verification at account opening",
      "sharedWithBanks": 12,
      "endpoint": "api.kyc-provider-y.com",
      "tlsVersion": "1.3",
      "algorithm": "ECDHE-RSA-2048",
      "vendorQMS": 41,
      "hndlRisk": "HIGH",
      "dataType": "Biometric + identity records, 10-year retention",
      "migrationUrgency": "HIGH — PMLA retention window exceeds CRQC timeline"
    }
  ],
  "systemicRisks": [
    {
      "type": "CONCENTRATED_DEPENDENCY",
      "description": "12 Indian banks share the same KYC provider running RSA-2048",
      "recommendation": "RBI should mandate PQC readiness in Payment Aggregator re-registration 2026"
    }
  ]
}
```

---

## 6. Confidentiality Horizon Classification

Based on Mosca's Inequality (Michele Mosca, 2018):

```
HNDL Risk = (Time until CRQC) < (Migration Time + Data Retention Period)
```

When this inequality is true, data is at risk. When the margin is negative, data is *already* being harvested for future decryption.

### India Banking Data Retention Map

| Data Class | RBI/Legal Retention | CRQC Window (2030–2034) | HNDL Classification |
|------------|--------------------|-----------------------|--------------------|
| Loan agreement digital signatures | 15–20 years (Income Tax Act) | **Fully within window** | ⛔ CRITICAL |
| KYC documents | 10 years (PMLA 2002) | **Overlap 2026–2036** | 🔴 HIGH |
| UPI/NEFT transaction signing | 7–10 years (RBI mandate) | **Partial overlap** | 🟠 HIGH |
| Audit logs | 5–7 years | Marginal overlap | 🟡 MODERATE |
| Session keys / ephemeral TLS | Minutes-hours | No overlap | 🟢 LOW |
| SWIFT payment messages | 7 years (ISO 20022 standard) | Overlap | 🔴 HIGH |

### How It's Shown in Output

Standard scanner output:
> ❌ RSA-2048 detected. Quantum vulnerable.

CryptoPulse output:
> ⛔ RSA-2048 detected protecting loan agreement signing endpoint.
> Data retention mandate: 20 years (Income Tax Act Sec 44AB).
> CRQC probability window: 2030–2034.
> HNDL risk window: **OPEN NOW** — data signed today will enter retroactive decryption risk by 2029.
> Migration required by: **2027** to ensure full hybrid PQC deployment before risk window.
> Board-level business impact: Legal integrity of loan agreements signed 2025–2027 may be challenged.

---

## 7. Zero Trust Integration

NIST SP 800-207 (Zero Trust Architecture) and its 2023 extension SP 800-207A establish that every service-to-service connection must be authenticated and authorized dynamically using cryptographic identities — not implicit network trust.

Zero Trust assumes any connection can be compromised. CryptoPulse measures whether the cryptographic underpinning of those connections will remain trustworthy in a post-quantum world.

A key paradigm shift in ZTAs is the change in focus from security controls based on segmentation and isolation using network parameters to identities. This requires authentication and authorization policies based on application and service identities. Post-quantum cryptography is what makes those identities remain verifiable after Q-Day.

**CryptoPulse and Zero Trust are not alternatives — they are sequential requirements:**

```
Current state:    Zero Trust deployed + classical cryptography    → Secure today, quantum-vulnerable tomorrow
Target state:     Zero Trust deployed + PQC/hybrid cryptography   → Secure today AND post-quantum
CryptoPulse:      Measures the gap between these two states       → Produces the migration roadmap
```

**Where this surfaces in the scan:**
- mTLS endpoint detection: Are inter-service calls using mutual TLS? (ZTA signal)
- Certificate agility: Are service identity certs short-lived? (ZTA signal + migration ease indicator)
- SPIFFE/SVID compatibility: Can the identified certificate infrastructure support workload identity standards that PQC algorithms can slot into?

CryptoPulse annotates all Zero Trust-relevant findings in the CBOM with a `ztaReadiness` field, enabling CISO teams to see both their ZTA compliance posture and their PQC migration posture in a single report.

---

## 8. CBOM Output Schema

CryptoPulse generates a **Cryptographic Bill of Materials** in CycloneDX 1.5 format, aligned with OWASP CBOM specification and NIST NCCoE CBOM guidance from SP 1800-38C.

```json
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "serialNumber": "urn:uuid:a3f7c21b-...",
  "metadata": {
    "timestamp": "2026-02-27T10:00:00Z",
    "target": "api.hdfc.com",
    "scanType": "external-tls-plus-ecosystem",
    "cryptopulseVersion": "2.0"
  },
  "components": [
    {
      "type": "cryptographic-asset",
      "name": "TLS Endpoint — api.hdfc.com",
      "cryptoProperties": {
        "assetType": "protocol",
        "algorithmProperties": {
          "primitive": "AE",
          "parameterSetIdentifier": "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
          "tlsVersion": "1.3",
          "keyExchange": "ECDHE-RSA-2048",
          "nistSecurityStrength": 112
        }
      },
      "qmsAnnotation": {
        "quantumVulnerable": true,
        "nistDeprecationYear": 2031,
        "hndlRiskClass": "HIGH",
        "confidentialityHorizon": "15 years (loan agreement signing)",
        "hndlWindowOpens": "2029",
        "migrationPathway": "hybrid-ecdhe-x25519+ml-kem → full-ml-kem",
        "migrationDifficulty": "MODERATE",
        "priorityRank": 2
      },
      "ztaAnnotation": {
        "mtlsEnabled": false,
        "certRotationDays": 365,
        "ztaReadiness": "PARTIAL"
      }
    }
  ],
  "bankQMS": {
    "overallScore": 74,
    "band": "Migration-Possible",
    "dimensions": {
      "tlsVersionAdoption": 82,
      "algorithmDistribution": 61,
      "certRotationFrequency": 78,
      "cryptoAgility": 74,
      "vendorDiversity": 55,
      "pqcPresence": 8
    }
  },
  "ecosystemQMS": {
    "overallScore": 39,
    "band": "Migration-At-Risk",
    "ecosystemDelta": -35,
    "weakestLink": {
      "vendor": "OTP-Gateway-X",
      "role": "SMS Authentication",
      "score": 18,
      "sharedWithBanks": 6
    }
  },
  "confidentialityHorizon": {
    "criticalDataClass": "Loan Agreement Signing",
    "retentionYears": 20,
    "hndlExposureWindow": "2029–2046",
    "immediateActionRequired": true
  },
  "regulatoryFlags": [
    {
      "regulation": "NIST IR 8547",
      "status": "DEADLINE AT RISK",
      "detail": "RSA-2048 deprecated by 2031. Migration time estimate: 2–3 years from QMS 74 baseline."
    },
    {
      "regulation": "India NQM Quantum-Safe Plan Feb 2026",
      "status": "ACTION REQUIRED",
      "detail": "Cryptographic inventory (this CBOM) complete. Migration roadmap not yet initiated."
    },
    {
      "regulation": "RBI Master Directions Cyber Resilience July 2024",
      "status": "PARTIAL COMPLIANCE",
      "detail": "Third-party cryptographic risk not inventoried. Ecosystem QMS identifies 3 high-risk vendor connections."
    }
  ]
}
```

---

## 9. Technical Stack

### Core Scanner
```
Language:         Python 3.11+
TLS Probing:      sslyze 5.x — full TLS handshake, cipher enumeration, cert chain
                  cryptography 41.x — X.509 parsing, OID lookup, key size extraction
                  pyOpenSSL — supplemental chain validation
Async Engine:     asyncio + aiohttp — concurrent scanning without blocking
Certificate CT:   crt.sh API — passive subdomain and cert history discovery
```

### Ecosystem Mapper
```
DNS Enumeration:  dnspython — passive subdomain discovery
CT Log Access:    crt.sh public API — certificate transparency records
Public Registries: NPCI member list, RBI PA registry (scraped/parsed)
Graph Engine:     NetworkX — ecosystem relationship graph construction
Vendor Fingerprinting: Custom TLS extension + cert CN pattern matching
```

### Analysis & Scoring
```
OID Classifier:   Rule engine mapping X.509 OIDs → algorithm family + NIST strength
QMS Engine:       Weighted scoring, configurable per deployment
CBOM Generator:   CycloneDX 1.5 Python library (cyclonedx-python-lib)
HNDL Calculator:  Mosca's Inequality applied per data class × retention period
```

### Output & Reporting
```
PDF Reports:      WeasyPrint — executive brief + full technical report
JSON/API:         FastAPI — programmatic output for SIEM/GRC integrations
Dashboard:        React + Recharts — live scan visualization + ecosystem graph
CBOM Export:      CycloneDX JSON — compatible with OWASP Dependency-Track
```

### Infrastructure
```
Deployment:       Docker Compose (scanner + API + dashboard + redis queue)
Scanning ethics:  Rate-limited, respectful profiles; no DoS risk to targets
Auth:             JWT-gated API; scan attribution logged
```

---

## 10. Regulatory Compliance Matrix

| Regulation | Mandate Relevant to CryptoPulse | Output Mapping |
|------------|--------------------------------|----------------|
| **RBI Cybersecurity Framework 2016 (updated 2024)** | Board-approved crypto policy distinct from IT policy; SOC continuous monitoring; third-party vendor crypto risk | CBOM = crypto inventory; Ecosystem QMS = third-party risk report; QMS bands = CISO dashboard input |
| **RBI Master Directions — Cyber Resilience & Digital Payment Security (July 2024)** | PSOs must identify, monitor, control and manage cyber risks across digital payment ecosystem including unregulated entities | Ecosystem Risk Graph directly targets "unregulated entities in the payment ecosystem" mandate |
| **NPCI UPI API Security Guidelines OC-215A (May 2025)** | Exhaustive API inventories; TLS 1.3+ mandated; CERT-In audits | API scanning module; TLS version score feeds directly into NPCI compliance evidence |
| **India National Plan for Quantum-Safe Security (Feb 2026)** | Cryptographic inventories mandatory; CBOM in procurement; tiered certification | CBOM output is the mandated cryptographic inventory document |
| **NIST FIPS 203/204/205 (Aug 2024)** | ML-KEM, ML-DSA, SLH-DSA as approved algorithms | Algorithm classifier recognizes all three; migration pathway recommendations target these standards |
| **NIST SP 800-208** | LMS/XMSS for stateful hash-based signatures (firmware, code signing) | Flagged as migration target for code/firmware signing endpoints |
| **NIST IR 8547** | RSA/ECC at 112-bit deprecated by 2031 | Every RSA-2048 finding annotated with 2031 deadline and years-remaining counter |
| **NIST SP 800-57 Pt.1** | Cryptographic key management lifecycle | Key size → security strength mapping in all CBOM entries |
| **NIST SP 800-207 / 207A (Zero Trust)** | Cryptographic service identities; continuous authentication | ZTA readiness annotations in CBOM; mTLS detection feeds ztaReadiness field |
| **DORA Art. 9(2) (EU, Jan 2025)** | Cryptographic agility, ICT risk management | Relevant for Indian banks with EU operations (SBI, ICICI, HDFC all have EU presence) |
| **SWIFT CSP** | Evolving PQC readiness guidance for SWIFT-connected banks | API endpoint scanning covers SWIFT-facing payment gateways |
| **PMLA 2002 (AML)** | KYC documents retained 10 years | 10-year retention feeds HNDL risk calculation for KYC endpoints |

---

## 11. Internal Agent Design Spec

The external scanning layer provides full QMS and Ecosystem QMS capability for demo and production use against external endpoints. The internal agent extends coverage to intranet services, inter-service mTLS, key material stores, and HSM configurations — without requiring third-party access to sensitive data.

**Design principle:** Read-only. Passive. No key material access. CBOM delta format only — the agent reports what cryptographic primitives exist, not what keys are in use.

```
┌─────────────────────────────────────────────┐
│           Bank Internal Network             │
│                                             │
│  ┌─────────────────────────────────────┐    │
│  │  CryptoPulse Agent v0.1 (Read-Only) │    │
│  │                                     │    │
│  │  Discovers via:                     │    │
│  │  • /proc/net/tcp (TLS port scan)    │    │
│  │  • Java KeyStore enumeration        │    │
│  │  • OpenSSL version detection        │    │
│  │  • eBPF syscall tracing (passive)   │    │
│  │    — reads crypto_init() calls      │    │
│  │    — identifies algorithm names     │    │
│  │    — never accesses key bytes       │    │
│  │  • Service mesh config read         │    │
│  │    (Istio/Linkerd sidecar configs)  │    │
│  │                                     │    │
│  │  Does NOT:                          │    │
│  │  • Access private keys              │    │
│  │  • Modify any config                │    │
│  │  • Exfiltrate traffic               │    │
│  └─────────────────────────────────────┘    │
│                    │                        │
│            Encrypted CBOM delta             │
│           (algorithm names only)            │
└────────────────────┼────────────────────────┘
                     ▼
         CryptoPulse SaaS / On-Prem
         QMS recalculation merges
         internal + external data
```

**Value of internal agent on QMS:** A bank showing QMS 74 externally (TLS 1.3 on all public APIs) could show QMS 31 with internal data added (TLS 1.2 on all inter-service calls, RSA-2048 in Java KeyStore with 5-year rotation). The external score would be dangerously misleading without it.

---

## 12. Validated Research Backing

**NIST Standards (Finalized)**
- FIPS 203, 204, 205 — PQC standards (August 2024)
- SP 800-208 — Stateful hash-based signature schemes (LMS/XMSS)
- SP 800-57 Part 1 — Cryptographic key lifecycle management
- IR 8547 — Transition to post-quantum standards (deprecation timeline)
- SP 1800-38C — Migration to PQC (NCCoE practice guide)
- SP 800-207 / 800-207A — Zero Trust Architecture

**Indian Regulatory**
- RBI Cybersecurity Framework (DBS.CO/CSITE/BC.11 — June 2016)
- RBI Master Directions on Cyber Resilience and Digital Payment Security Controls (July 2024)
- NPCI UPI API Security Guidelines OC-215A (May 2025)
- India National Quantum Mission (Cabinet April 2023 — ₹6,003 crore)
- India National Plan for Quantum-Safe Security (C-DOT, February 2026)
- PMLA 2002 (data retention baseline)

**Industry Research**
- ISB "Quantum Resilient Banking: Strategies for a Secure Transition" — 2.4/5 readiness score
- RBIH Whitepaper — Securing Indian Banking in the Age of Quantum Computing
- Mastercard R&D White Paper "Migration to Post-Quantum Cryptography" (2025)
- BIS Papers No. 158 — "Quantum Readiness for the Financial System" (2024)
- BIS "Project Leap" — Quantum-Proofing Payment Systems
- Post-Quantum Financial Infrastructure Framework (PQFIF) — SEC filing, Feb 2025
- Help Net Security — "Quantum security is turning into a supply chain problem" (Feb 20, 2026)
- IBM — "DORA and your quantum-safe cryptography migration"
- World Economic Forum — "Banking in the quantum technologies era" (2025)
- Entrust — "Preparing Payments for the Quantum Computing Disruption" (Jan 2025)
- Encryption Consulting — "Post-Quantum Cryptography Migration Plan" (2025)
- Mosca, M. (2018) — "Cybersecurity in an Era with Quantum Computers: Will We Be Ready?" (Mosca's Inequality)

---

## 13. Roadmap

### Phase 1 — MVP (Hackathon Demo)
- [x] TLS 1.2/1.3 detection and cipher enumeration
- [x] RSA/ECC key extraction from X.509 certs
- [x] QMS calculation engine (6 dimensions)
- [x] CBOM generation (CycloneDX)
- [x] PDF report (executive + technical variants)
- [x] React dashboard with scan visualization
- [x] Basic ecosystem mapper (CT log + known third-party probing)

### Phase 2 — Q3 2026
- [ ] Full ecosystem graph (NPCI members + RBI PA registry integration)
- [ ] Cross-bank concentration risk identification
- [ ] Confidentiality Horizon auto-classification per endpoint
- [ ] VPN/IKEv2 scanning
- [ ] ZTA readiness annotations in CBOM

### Phase 3 — Q4 2026
- [ ] Internal agent (eBPF-based, read-only)
- [ ] SIEM integration (Splunk, IBM QRadar)
- [ ] Continuous monitoring mode + drift alerts
- [ ] Multi-bank anonymized industry benchmarking

### Phase 4 — 2027
- [ ] CERT-In regulatory reporting output format
- [ ] RBI IT Returns compliance module
- [ ] India National PQC Certification Program alignment
- [ ] NPCI ecosystem-level risk dashboard (pilot with NPCI)

---

*CryptoPulse is built on a single insight that existing tools missed: the quantum threat to Indian banking is not a bank-level problem. It is an ecosystem-level problem. And it was never mapped until now.*
