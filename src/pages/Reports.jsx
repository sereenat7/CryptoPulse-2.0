import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, FileText, Code, CheckCircle, AlertOctagon } from 'lucide-react';

export default function Reports() {
    const { domain } = useParams();
    const [activeTab, setActiveTab] = useState('executive');

    const targetDomain = domain || 'hdfc.com';

    const cbomMock = `{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "serialNumber": "urn:uuid:a3f7c21b-...",
  "metadata": {
    "timestamp": "${new Date().toISOString()}",
    "target": "${targetDomain}",
    "scanType": "external-tls-plus-ecosystem",
    "cryptopulseVersion": "2.0"
  },
  "components": [
    {
      "type": "cryptographic-asset",
      "name": "TLS Endpoint — api.${targetDomain}",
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
        "hndlWindowOpens": "2029"
      }
    }
  ],
  "ecosystemQMS": {
    "overallScore": 39,
    "band": "Migration-At-Risk",
    "weakestLink": {
      "vendor": "OTP-Gateway-X",
      "score": 18
    }
  }
}`;

    return (
        <div className="container" style={{ paddingBottom: '3rem', maxWidth: '900px' }}>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <Link to={`/results/${domain}`} className="btn btn-outline" style={{ border: 'none', padding: '0.5rem' }}>
                    <ArrowLeft size={18} /> Back to Dashboard
                </Link>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button className="btn btn-primary" onClick={() => alert('PDF generation initiated.')}>
                        <Download size={18} /> Export Results
                    </button>
                </div>
            </div>

            <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>Compliance & Export</h1>
                <p style={{ color: 'var(--text-secondary)' }}>Pre-generated regulatory reporting for {targetDomain}</p>
            </div>

            <div className="glass-panel" style={{ overflow: 'hidden' }}>
                {/* Tabs */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.2)' }}>
                    <TabButton
                        active={activeTab === 'executive'}
                        onClick={() => setActiveTab('executive')}
                        icon={<FileText size={18} />}
                        label="Executive Brief"
                    />
                    <TabButton
                        active={activeTab === 'technical'}
                        onClick={() => setActiveTab('technical')}
                        icon={<CheckCircle size={18} />}
                        label="Technical Report"
                    />
                    <TabButton
                        active={activeTab === 'cbom'}
                        onClick={() => setActiveTab('cbom')}
                        icon={<Code size={18} />}
                        label="CBOM JSON"
                    />
                </div>

                {/* Content */}
                <div style={{ padding: '2.5rem' }}>
                    {activeTab === 'executive' && (
                        <div className="fade-in">
                            <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem', color: 'white' }}>Executive Summary: High Risk Active</h2>

                            <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                                <p>
                                    <strong>1. The Bank Gap:</strong> {targetDomain}'s internal systems scored a QMS of 74. Migration is possible within 18 months. However, the ecosystem score is 39, indicating critical third-party dependencies that bypass the bank's internal security posture.
                                </p>
                                <div style={{ padding: '1.5rem', background: 'var(--status-critical-glow)', borderLeft: '4px solid var(--status-critical)', borderRadius: '0 8px 8px 0', margin: '1rem 0' }}>
                                    <h4 style={{ color: '#ff6b6b', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <AlertOctagon size={18} /> Systemic Vendor Risk Detected
                                    </h4>
                                    <p style={{ color: 'white', margin: 0 }}>
                                        OTP Gateway X operates on RSA-2048 / TLS 1.2, rendering authentication channels quantum-vulnerable immediately. This vendor is shared by 6 primary banks.
                                    </p>
                                </div>
                                <p>
                                    <strong>2. Regulatory Horizon:</strong> Data signed today (e.g. loan agreements with 20-year retention) enters retroactive forgery risk starting in 2029 due to Harvest-Now-Decrypt-Later activity.
                                </p>
                                <p>
                                    <strong>3. Action Required:</strong> Board-level coordination is required to compel cryptographic upgrades across the 3 critical-path vendors identified in the Ecosystem Graph.
                                </p>
                            </div>
                        </div>
                    )}

                    {activeTab === 'technical' && (
                        <div className="fade-in">
                            <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem', color: 'white' }}>Audit Findings & Regulatory Mapping</h2>

                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                                        <th style={{ padding: '1rem 0' }}>Regulatory Body / Mandate</th>
                                        <th style={{ padding: '1rem 0' }}>Status</th>
                                        <th style={{ padding: '1rem 0' }}>Detail</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <td style={{ padding: '1rem 0', color: 'white' }}>NIST IR 8547</td>
                                        <td style={{ padding: '1rem 0' }}><span style={{ color: 'var(--status-critical)' }}>Deadline at Risk</span></td>
                                        <td style={{ padding: '1rem 0', lineHeight: 1.4 }}>RSA-2048 deprecated by 2031. Migration estimate: 2-3 years.</td>
                                    </tr>
                                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <td style={{ padding: '1rem 0', color: 'white' }}>NQM Quantum-Safe Plan 2026</td>
                                        <td style={{ padding: '1rem 0' }}><span style={{ color: 'var(--status-warning)' }}>Action Req.</span></td>
                                        <td style={{ padding: '1rem 0', lineHeight: 1.4 }}>Inventory CBOM generated. Migration roadmap pending.</td>
                                    </tr>
                                    <tr>
                                        <td style={{ padding: '1rem 0', color: 'white' }}>RBI Cyber Resilience 2024</td>
                                        <td style={{ padding: '1rem 0' }}><span style={{ color: 'var(--status-warning)' }}>Partial</span></td>
                                        <td style={{ padding: '1rem 0', lineHeight: 1.4 }}>Internal compliance met. Ecosystem third-party risk flagged.</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    )}

                    {activeTab === 'cbom' && (
                        <div className="fade-in">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h2 style={{ fontSize: '1.5rem', color: 'white', margin: 0 }}>CycloneDX 1.5 Payload</h2>
                                <button className="btn btn-outline" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={() => navigator.clipboard.writeText(cbomMock)}>
                                    Copy JSON
                                </button>
                            </div>
                            <pre style={{
                                background: 'rgba(0,0,0,0.4)',
                                padding: '1.5rem',
                                borderRadius: '8px',
                                overflowX: 'auto',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-secondary)',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.85rem',
                                lineHeight: 1.5
                            }}>
                                {cbomMock}
                            </pre>
                        </div>
                    )}
                </div>
            </div>

            <style>{`
        .fade-in {
          animation: fade-in-up 0.3s ease;
        }
      `}</style>
        </div>
    );
}

function TabButton({ active, onClick, icon, label }) {
    return (
        <button
            onClick={onClick}
            style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                padding: '1.25rem',
                background: active ? 'rgba(255,255,255,0.05)' : 'transparent',
                border: 'none',
                borderBottom: active ? '2px solid var(--accent-blue)' : '2px solid transparent',
                color: active ? 'white' : 'var(--text-muted)',
                fontFamily: 'var(--font-sans)',
                fontSize: '1rem',
                fontWeight: active ? 500 : 400,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => { if (!active) e.currentTarget.style.color = 'var(--text-primary)' }}
            onMouseLeave={(e) => { if (!active) e.currentTarget.style.color = 'var(--text-muted)' }}
        >
            {icon} {label}
        </button>
    );
}
