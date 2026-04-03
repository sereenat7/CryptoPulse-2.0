import { Link } from 'react-router-dom';
import { Shield, Layers, Search, Globe, Network, AlertTriangle, Clock, ArrowRight } from 'lucide-react';

export default function Methodology() {
  return (
    <div className="container" style={{ padding: '3rem 24px 4rem', maxWidth: '800px' }}>
      
      {/* Header */}
      <div className="cyber-hover" style={{ marginBottom: '3rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <h1 className="glow-hover" style={{ 
          fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', 
          fontWeight: 700, 
          marginBottom: '1rem',
          color: 'var(--text-primary)'
        }}>
          How QMS Works
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.7 }}>
          The Quantum Migration Score (QMS) measures how difficult it will be for an organisation 
          to migrate from current cryptographic standards to post-quantum safe alternatives.
        </p>
      </div>

      {/* 5-Layer Scanning Pipeline */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Layers size={20} color="var(--accent-cyan)" /> 5-Layer Scanning Pipeline
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          CryptoPulse uses five layers of discovery running in parallel to build a complete picture 
          of an institution's cryptographic posture in approximately 65 seconds.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[
            {
              layer: '1',
              title: 'Certificate Transparency Logs',
              desc: 'Every SSL certificate ever issued is publicly logged. We query crt.sh, Google CT, and Cloudflare CT to find every subdomain a bank has ever secured — including internal APIs, third-party integrations, and decommissioned services.',
              result: '200–400 subdomains per bank',
              icon: Shield,
            },
            {
              layer: '2',
              title: 'Passive DNS Databases',
              desc: 'Historical DNS records from SecurityTrails, CIRCL, and RiskIQ reveal CNAME chains that expose vendor relationships — e.g. payments.sbi.co.in → sbi.billdesk.com reveals BillDesk integration without SBI disclosing it.',
              result: 'Vendor relationships via CNAME chains',
              icon: Search,
            },
            {
              layer: '3',
              title: 'Active Reconnaissance',
              desc: 'Industry-standard tools (subfinder, dnsx, httpx from ProjectDiscovery) query 50+ sources simultaneously, resolve live hosts, and categorise endpoints as API, Web, Internal, or Legacy.',
              result: '200–400 live endpoints confirmed',
              icon: Globe,
            },
            {
              layer: '4',
              title: 'Internet-Wide Scan Databases',
              desc: 'Direct TLS scanning of internal infrastructure. We probe endpoints for cipher suites, certificate metadata, and key algorithms using our built-in scanner — no external APIs needed.',
              result: 'TLS fingerprints without active scanning',
              icon: Layers,
            },
            {
              layer: '5',
              title: 'Ecosystem-Specific Discovery',
              desc: 'Unique to CryptoPulse. We cross-reference the internal asset inventory (CMDB, API gateway configs, firewall rules, certificate evidence) to identify every vendor in the bank\'s critical path.',
              result: 'Complete vendor dependency map',
              icon: Network,
            },
          ].map((item, i) => {
            const Icon = item.icon;
            return (
              <div
                key={i}
                className="card-hover"
                style={{
                  padding: '1.25rem 1.5rem',
                  background: 'var(--bg-surface)',
                  border: '2px solid rgba(0, 180, 255, 0.15)',
                  borderRadius: '12px',
                  display: 'flex',
                  gap: '1rem',
                  alignItems: 'flex-start',
                  transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              >
                <div style={{ 
                  minWidth: 36, height: 36, borderRadius: '8px', 
                  background: 'rgba(0, 180, 255, 0.1)', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)',
                }}>
                  <Icon size={16} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                      Layer {item.layer} — {item.title}
                    </h3>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6, margin: 0, marginBottom: '0.5rem' }}>
                    {item.desc}
                  </p>
                  <span style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                    {item.result}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pipeline timing */}
        <div style={{
          marginTop: '1rem',
          padding: '1rem 1.5rem',
          background: 'var(--bg-main)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)',
          lineHeight: 1.8,
        }}>
          <div style={{ color: 'var(--text-muted)', marginBottom: '0.5rem', fontWeight: 600 }}>PIPELINE PHASES</div>
          Discovery (parallel, ~15s) <ArrowRight size={12} style={{ verticalAlign: 'middle', margin: '0 4px' }} />
          Resolution (dnsx, ~5s) <ArrowRight size={12} style={{ verticalAlign: 'middle', margin: '0 4px' }} />
          Fingerprinting (httpx, ~10s) <ArrowRight size={12} style={{ verticalAlign: 'middle', margin: '0 4px' }} />
          TLS Scan (sslyze, ~20s) <ArrowRight size={12} style={{ verticalAlign: 'middle', margin: '0 4px' }} />
          Ecosystem + QMS (~15s)
          <div style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>Total: ~60–75 seconds</div>
        </div>
      </section>

      {/* HNDL Threat Section */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={20} color="#f59e0b" /> Harvest Now, Decrypt Later (HNDL)
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          The most immediate quantum threat isn't future — it's happening now. Nation-state actors 
          are intercepting and storing encrypted data today, waiting for quantum computers to decrypt it later.
        </p>

        <div style={{
          padding: '1.5rem',
          background: 'rgba(239, 68, 68, 0.05)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          borderRadius: '12px',
          marginBottom: '1rem',
        }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: '#ef4444', marginBottom: '0.75rem' }}>
            Salt Typhoon — Why This Matters for Indian Banks
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, margin: 0 }}>
            Chinese state-sponsored hackers infiltrated critical infrastructure and global telecommunications 
            networks in a campaign known as Salt Typhoon. They used long-term persistence, traffic mirroring, 
            and embedded packet capture — quietly siphoning data for years. U.S. investigators determined 
            Salt Typhoon targeted some 80 nations, with at least 600 organizations notified by the FBI. 
            They exploited backdoors in telecommunications systems, then used trust relationships to laterally 
            access banking and financial infrastructure.
          </p>
        </div>

        <div style={{
          padding: '1.5rem',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          marginBottom: '1rem',
        }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
            Who Is Harvesting Data?
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {[
              { actor: 'NSA / GCHQ', desc: 'Open long-term encrypted data storage for future exploitation' },
              { actor: 'China (MSS)', desc: 'Aggressive HNDL targeting strategic technological and military intelligence' },
              { actor: 'North Korea / Iran', desc: 'Strategically harvest encrypted financial records, anticipating future quantum capabilities' },
              { actor: 'Cybercriminals', desc: 'Stealing and holding encrypted financial records, credentials, and personal data' },
            ].map((row, i) => (
              <div key={i} style={{ display: 'flex', gap: '1rem', padding: '0.5rem 0', borderBottom: i < 3 ? '1px solid var(--border-color)' : 'none' }}>
                <span style={{ minWidth: 130, fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem' }}>{row.actor}</span>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{row.desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{
          padding: '1rem 1.5rem',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.2)',
          borderRadius: '8px',
        }}>
          <p style={{ color: 'var(--text-primary)', fontSize: '0.9rem', margin: 0 }}>
            <strong>Key context:</strong> The Federal Reserve Board published "Harvest Now Decrypt Later: 
            Examining Post-Quantum Cryptography Risk in Financial Services" (FEDS 2025-093). Early 2025 
            research showed RSA-2048 breaking needs under a million physical qubits, with runtime of hours 
            to days — not the centuries previously assumed.
          </p>
        </div>
      </section>

      {/* What We Measure */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          What we measure
        </h2>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[
            {
              title: 'TLS Version Distribution',
              weight: '25%',
              desc: 'TLS 1.3 is required for PQC hybrid key exchange. TLS 1.2 and below cannot support post-quantum algorithms without breaking changes.',
              scoring: 'TLS 1.3: +25 | TLS 1.2: +10 | TLS 1.1/1.0: 0'
            },
            {
              title: 'Key Exchange Algorithms',
              weight: '25%',
              desc: 'ECDHE enables forward secrecy and is more amenable to hybrid PQC transition. RSA key exchange provides no forward secrecy.',
              scoring: 'ECDHE: +25 | DHE: +15 | RSA: 0'
            },
            {
              title: 'Public Key Algorithms',
              weight: '20%',
              desc: 'ECDSA P-384+ keys are shorter and faster to migrate. RSA-2048 is the most common vulnerable algorithm.',
              scoring: 'ECDSA P-384: +20 | RSA-4096: +15 | RSA-2048: +5 | RSA-1024: 0'
            },
            {
              title: 'Certificate Rotation Frequency',
              weight: '15%',
              desc: 'Shorter certificate lifespans indicate better PKI automation, essential for rapid PQC key rotation.',
              scoring: '90 days: +15 | 1 year: +10 | 2+ years: +5'
            },
            {
              title: 'Cipher Suite Hygiene',
              weight: '15%',
              desc: 'Deprecated ciphers (3DES, RC4, CBC mode) add technical debt that slows migration.',
              scoring: 'No deprecated: +15 | Some deprecated: +5 | Critical deprecated: 0'
            },
          ].map((item, i) => (
            <div
              key={i}
              style={{
                padding: '1.5rem',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {item.title}
                </h3>
                <span style={{ 
                  color: 'var(--accent-cyan)', 
                  fontSize: '0.8rem', 
                  fontFamily: 'var(--font-mono)',
                  background: 'rgba(0, 180, 255, 0.1)',
                  padding: '2px 8px',
                  borderRadius: '4px'
                }}>
                  {item.weight}
                </span>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '0.75rem' }}>
                {item.desc}
              </p>
              <div style={{ 
                fontSize: '0.8rem', 
                fontFamily: 'var(--font-mono)', 
                color: 'var(--text-muted)',
                background: 'var(--bg-main)',
                padding: '0.5rem 0.75rem',
                borderRadius: '6px'
              }}>
                {item.scoring}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bank QMS vs Ecosystem QMS */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          Bank QMS vs Ecosystem QMS
        </h2>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div style={{
            padding: '1.5rem',
            background: 'rgba(0, 180, 255, 0.05)',
            border: '1px solid rgba(0, 180, 255, 0.2)',
            borderRadius: '12px'
          }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: '0.75rem' }}>
              Bank QMS
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6 }}>
              Measures the cryptographic posture of infrastructure directly owned and operated by the bank. 
              Includes web portals, mobile APIs, payment endpoints, and internal systems.
            </p>
          </div>
          
          <div style={{
            padding: '1.5rem',
            background: 'rgba(239, 68, 68, 0.05)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            borderRadius: '12px'
          }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#ef4444', marginBottom: '0.75rem' }}>
              Ecosystem QMS
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6 }}>
              Measures the cryptographic posture of third-party vendors the bank depends on.
              Includes OTP gateways, KYC providers, payment aggregators, CDNs, and NPCI connections.
            </p>
          </div>
        </div>

        <div style={{
          marginTop: '1.5rem',
          padding: '1rem 1.5rem',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.2)',
          borderRadius: '8px'
        }}>
          <p style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>
            <strong>Key insight:</strong> Ecosystem QMS is consistently 15-35 points lower than Bank QMS 
            across all institutions we've scanned. The weakest link is never the bank — it's the vendors.
          </p>
        </div>
      </section>

      {/* Role of LLM */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Where AI fits — and where it doesn't
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1rem' }}>
          The scanning, parsing, scoring, and CBOM generation are all deterministic operations. TLS handshakes 
          return exact data. Certificate OIDs map to exact algorithms. QMS is weighted math. An LLM is not used 
          for any measurement or scoring.
        </p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1rem' }}>
          AI is used in three places only:
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[
            { title: 'Annual report parsing', desc: 'Extracting vendor names from unstructured PDF text that rule-based parsing would miss.' },
            { title: 'Migration roadmap generation', desc: 'Turning QMS data and CBOM findings into a contextual, specific migration roadmap — not a template.' },
            { title: 'Executive brief writing', desc: 'Translating cryptographic findings into board-level business language automatically for each scan.' },
          ].map((item, i) => (
            <div key={i} style={{ padding: '0.75rem 1rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>{item.title}</span>
              <span style={{ color: 'var(--text-muted)', margin: '0 0.5rem' }}>—</span>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{item.desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Confidentiality Horizon */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Clock size={20} color="var(--accent-cyan)" /> Confidentiality Horizon
        </h2>
        
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          The Confidentiality Horizon calculates when specific types of data will become vulnerable 
          based on their retention requirements and expected CRQC (Cryptographically Relevant Quantum Computer) 
          arrival timelines. Most experts expect CRQC between 2030 and 2034.
        </p>

        <div style={{
          padding: '1.5rem',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px'
        }}>
          <h4 style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            FORMULA
          </h4>
          <div style={{ 
            fontSize: '1rem', 
            fontFamily: 'var(--font-mono)', 
            color: 'var(--accent-cyan)',
            background: 'var(--bg-main)',
            padding: '1rem',
            borderRadius: '8px',
            marginBottom: '1rem',
            textAlign: 'center'
          }}>
            Risk Year = CRQC Arrival - Retention Period
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Example: A loan document signed in 2024 with 20-year retention is protected until 2044. 
            If CRQC arrives in 2032, the signature can be forged 12 years before the document expires.
            <br /><br />
            <strong>Risk Year = 2032 - (2044 - 2024) = 2012</strong> — meaning the document was vulnerable from the day it was signed.
          </p>
        </div>
      </section>

      {/* Data Sources */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          Data sources
        </h2>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[
            { source: 'Internal Asset Inventory', provider: 'CMDB, config/asset_inventory.json' },
            { source: 'Internal DNS Zone Records', provider: 'config/internal_subdomains.json' },
            { source: 'Active Enumeration', provider: 'DNS brute-force (88 banking wordlist)' },
            { source: 'TLS Inspection', provider: 'Direct TLS handshake analysis (offline)' },
            { source: 'PKI Certificate Inventory', provider: 'config/cert_inventory.json' },
            { source: 'Vendor Dependency Mapping', provider: 'CMDB, API Gateway, Firewall rules' },
          ].map((item, i) => (
            <div 
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px'
              }}
            >
              <span style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>{item.source}</span>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', fontFamily: 'var(--font-mono)' }}>{item.provider}</span>
            </div>
          ))}
        </div>
      </section>

      {/* CBOM Output */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          CBOM output format
        </h2>
        
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          CryptoPulse generates Cryptographic Bills of Materials in CycloneDX 1.5 format, 
          aligned with NIST NCCoE SP 1800-38C guidelines and India's February 2026 NQM mandate requirements.
        </p>

        <div style={{
          padding: '1rem',
          background: 'var(--bg-main)',
          borderRadius: '8px',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)',
          overflow: 'auto'
        }}>
          <pre style={{ margin: 0 }}>{`{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "components": [
    {
      "type": "cryptographic-asset",
      "name": "api.example.com TLS Certificate",
      "cryptoProperties": {
        "algorithmProperties": {
          "primitive": "RSA",
          "keyLength": 2048,
          "nistQuantumSecurityLevel": 0
        }
      }
    }
  ]
}`}</pre>
        </div>
      </section>

      {/* Regulatory References */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          Regulatory references
        </h2>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[
            { name: 'NIST IR 8547', desc: 'Status Report on the Fourth Round of the NIST Post-Quantum Cryptography Standardization Process' },
            { name: 'NIST SP 800-57', desc: 'Recommendation for Key Management' },
            { name: 'NCCoE SP 1800-38C', desc: 'Migration to Post-Quantum Cryptography' },
            { name: 'RBI Master Directions July 2024', desc: 'Master Direction on Information Technology Governance, Risk, Controls and Assurance Practices' },
            { name: 'India NQM Feb 2026', desc: 'National Quantum Mission cryptographic inventory mandate for financial institutions' },
          ].map((ref, i) => (
            <div
              key={i}
              style={{
                padding: '1rem 1.25rem',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px'
              }}
            >
              <div style={{ fontWeight: 600, color: 'var(--accent-cyan)', fontSize: '0.9rem', marginBottom: '0.25rem' }}>
                {ref.name}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                {ref.desc}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <div style={{ textAlign: 'center' }}>
        <Link 
          to="/enterprise"
          style={{
            display: 'inline-block',
            padding: '0.875rem 2rem',
            background: 'var(--accent-cyan)',
            color: '#000',
            textDecoration: 'none',
            borderRadius: '8px',
            fontWeight: 600
          }}
        >
          Run a scan
        </Link>
      </div>
    </div>
  );
}
