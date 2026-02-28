import { Link } from 'react-router-dom';

export default function Methodology() {
  return (
    <div className="container" style={{ padding: '3rem 24px 4rem', maxWidth: '800px' }}>
      
      {/* Header */}
      <div style={{ marginBottom: '3rem' }}>
        <h1 style={{ 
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

      {/* Confidentiality Horizon */}
      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          Confidentiality Horizon
        </h2>
        
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          The Confidentiality Horizon calculates when specific types of data will become vulnerable 
          based on their retention requirements and expected CRQC (Cryptographically Relevant Quantum Computer) 
          arrival timelines.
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
            { source: 'Certificate Transparency Logs', provider: 'crt.sh, Google CT, Cloudflare CT' },
            { source: 'Passive DNS', provider: 'SecurityTrails, CIRCL, RiskIQ' },
            { source: 'Active Enumeration', provider: 'subfinder, dnsx, httpx (ProjectDiscovery)' },
            { source: 'TLS Inspection', provider: 'sslyze (direct handshake analysis)' },
            { source: 'Internet-wide Scans', provider: 'Shodan, Censys' },
            { source: 'Browser API Mapping', provider: 'URLScan.io' },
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
          Run a scan →
        </Link>
      </div>
    </div>
  );
}
