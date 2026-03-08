import { useState } from 'react';
import {
  Shield, ShieldCheck, AlertTriangle, CheckCircle2,
  XCircle, ArrowRight, Clock, Lock, FileText,
} from 'lucide-react';

/* ── helpers ─────────────────────────────────────────────── */

const STATUS = {
  COMPLIANT: 'Compliant',
  PARTIAL: 'Partially Compliant',
  NON_COMPLIANT: 'Non-Compliant',
};

const statusColor = (s) =>
  s === STATUS.COMPLIANT ? '#22c55e'
    : s === STATUS.PARTIAL ? '#f59e0b'
      : '#dc2626';

const statusBg = (s) =>
  s === STATUS.COMPLIANT ? 'rgba(34,197,94,0.10)'
    : s === STATUS.PARTIAL ? 'rgba(245,158,11,0.10)'
      : 'rgba(220,38,38,0.10)';

const statusBorder = (s) =>
  s === STATUS.COMPLIANT ? 'rgba(34,197,94,0.25)'
    : s === STATUS.PARTIAL ? 'rgba(245,158,11,0.25)'
      : 'rgba(220,38,38,0.25)';

const StatusIcon = ({ status, size = 16 }) => {
  if (status === STATUS.COMPLIANT)
    return <CheckCircle2 size={size} color="#22c55e" />;
  if (status === STATUS.PARTIAL)
    return <AlertTriangle size={size} color="#f59e0b" />;
  return <XCircle size={size} color="#dc2626" />;
};

/* ── regulation evaluator ────────────────────────────────── */

function evaluateRegulations(d) {
  if (!d) return [];
  const tls = d.tlsVersions || {};
  const keys = d.keyAlgorithms || {};
  const dep = d.deprecatedFeatures || [];
  const qms = d.bankQms || 0;
  const hndl = d.hndlStatus || 'OPEN';
  const hasPqcAlgo = (keys.ed25519 || 0) > 0;
  const allTls13 = (tls.tls13 || 0) === 100;
  const noDeprecated = dep.length === 0;

  return [
    {
      id: 'rbi-csf',
      name: 'RBI Master Direction — Cyber Security Framework',
      date: 'July 2024',
      status: qms >= 70 && noDeprecated ? STATUS.COMPLIANT
        : qms >= 40 ? STATUS.PARTIAL : STATUS.NON_COMPLIANT,
      requirements: [
        'Board-approved IT strategy covering crypto inventory',
        'Continuous monitoring of cryptographic controls',
        'Vendor / third-party risk assessment for crypto posture',
        'Incident response plan covering quantum-era threats',
      ],
      actions: qms >= 70 && noDeprecated
        ? ['Maintain continuous compliance monitoring']
        : [
          'Conduct full cryptographic asset inventory',
          'Remove deprecated cipher suites & protocols',
          'Establish board-level quantum migration policy',
        ],
    },
    {
      id: 'nist-ir8547',
      name: 'NIST IR 8547 — PQC Migration Timeline',
      date: '2024',
      status: hasPqcAlgo && qms >= 60 ? STATUS.PARTIAL : STATUS.NON_COMPLIANT,
      requirements: [
        'Deprecate RSA & ECDSA for new systems by 2030',
        'Disallow classical-only key establishment by 2035',
        'Complete CBOM (Cryptographic Bill of Materials)',
        'Hybrid PQC deployment for high-value assets',
      ],
      actions: hasPqcAlgo
        ? [
          'Expand PQC hybrid deployment across all endpoints',
          'Generate and maintain CBOM for CERT-In submission',
        ]
        : [
          'Begin PQC pilot with ML-KEM-768 hybrid key exchange',
          'Inventory all RSA / ECDSA certificate dependencies',
          'Establish migration timeline per NIST IR 8547 phases',
        ],
    },
    {
      id: 'fips-203',
      name: 'NIST FIPS 203 — ML-KEM (Kyber)',
      date: 'Aug 2024',
      status: STATUS.NON_COMPLIANT,
      requirements: [
        'ML-KEM-768 for key encapsulation (128-bit PQ security)',
        'Replace RSA / ECDH key exchange with ML-KEM',
        'Support hybrid mode (X25519 + ML-KEM-768) during transition',
      ],
      actions: [
        'Deploy ML-KEM-768 in TLS 1.3 hybrid handshake (staging)',
        'Validate ML-KEM interoperability with HSM vendors',
        `Migrate ${keys.rsa2048 || 0}% RSA-2048 key exchanges to ML-KEM`,
      ],
    },
    {
      id: 'fips-204',
      name: 'NIST FIPS 204 — ML-DSA (Dilithium)',
      date: 'Aug 2024',
      status: STATUS.NON_COMPLIANT,
      requirements: [
        'ML-DSA-65 for digital signatures (128-bit PQ security)',
        'Replace ECDSA / RSA signatures in certificates',
        'Code-signing and document signing migration',
      ],
      actions: [
        'Evaluate ML-DSA-65 certificate issuance with CA vendors',
        `Plan migration of ${keys.ecdsa || 0}% ECDSA endpoints`,
        'Test ML-DSA signature verification in NEFT/RTGS flows',
      ],
    },
    {
      id: 'fips-205',
      name: 'NIST FIPS 205 — SLH-DSA (SPHINCS+)',
      date: 'Aug 2024',
      status: STATUS.NON_COMPLIANT,
      requirements: [
        'Hash-based stateless signatures as conservative fallback',
        'SLH-DSA-128s for firmware / root-of-trust signing',
        'Complementary to ML-DSA for defence-in-depth',
      ],
      actions: [
        'Evaluate SLH-DSA for firmware update verification',
        'Plan dual-signature scheme (ML-DSA + SLH-DSA) for critical ops',
        'Include SLH-DSA in long-term crypto-agility roadmap',
      ],
    },
    {
      id: 'india-nqm',
      name: 'India NQM — CBOM Mandatory (FY 2027-28)',
      date: 'Feb 2026',
      status: qms >= 50 ? STATUS.PARTIAL : STATUS.NON_COMPLIANT,
      requirements: [
        'Cryptographic Bill of Materials (CBOM) for all systems',
        'Quantum readiness assessment for financial infrastructure',
        'Annual PQC readiness reporting to MeitY',
        'National quantum-safe migration roadmap alignment',
      ],
      actions: [
        'Auto-generate CBOM from CryptoPulse scan inventory',
        'Map all cryptographic dependencies to NQM categories',
        'Prepare FY 2027-28 compliance submission template',
      ],
    },
    {
      id: 'pci-dss',
      name: 'PCI DSS v4.0 — Cryptographic Requirements',
      date: 'Mar 2024',
      status: allTls13 && noDeprecated ? STATUS.COMPLIANT
        : (tls.tls12 || 0) + (tls.tls13 || 0) >= 100 && noDeprecated ? STATUS.PARTIAL
          : STATUS.NON_COMPLIANT,
      requirements: [
        'Strong cryptography for cardholder data in transit',
        'TLS 1.2+ mandatory; TLS 1.3 recommended',
        'No deprecated algorithms (3DES, RC4, SHA-1)',
        'Key management procedures with crypto-period limits',
      ],
      actions: allTls13 && noDeprecated
        ? ['Maintain TLS 1.3 across all card-processing endpoints']
        : [
          `Upgrade remaining ${100 - (tls.tls13 || 0)}% endpoints to TLS 1.3`,
          ...(dep.length > 0 ? [`Remove deprecated: ${dep.join(', ')}`] : []),
          'Document key rotation procedures for PCI audit',
        ],
    },
    {
      id: 'certin',
      name: 'CERT-In Reporting Requirements',
      date: '2023',
      status: hndl !== 'CRITICAL' && qms >= 50 ? STATUS.PARTIAL : STATUS.NON_COMPLIANT,
      requirements: [
        '6-hour incident reporting for cyber events',
        'Maintain logs for 180 days (rolling)',
        'Report HNDL / quantum-threat vectors upon detection',
        'Synchronise NTP across all systems',
      ],
      actions: [
        'Configure automated CERT-In incident notification pipeline',
        hndl === 'CRITICAL'
          ? 'URGENT: Report active HNDL threat vector to CERT-In'
          : 'Document HNDL posture for next scheduled report',
        'Verify 180-day log retention across all scanned endpoints',
      ],
    },
  ];
}

/* ── algorithm migration data ────────────────────────────── */

function buildAlgoMigration(d) {
  if (!d) return [];
  const keys = d.keyAlgorithms || {};
  return [
    {
      current: 'RSA-2048',
      target: 'ML-KEM-768',
      standard: 'FIPS 203',
      usage: keys.rsa2048 || 0,
      type: 'Key Exchange',
      status: (keys.rsa2048 || 0) === 0 ? 'migrated' : (keys.rsa2048 || 0) < 50 ? 'in-progress' : 'pending',
    },
    {
      current: 'ECDSA (P-256)',
      target: 'ML-DSA-65',
      standard: 'FIPS 204',
      usage: keys.ecdsa || 0,
      type: 'Digital Signature',
      status: (keys.ecdsa || 0) === 0 ? 'migrated' : 'pending',
    },
    {
      current: 'Ed25519',
      target: 'ML-DSA-65',
      standard: 'FIPS 204',
      usage: keys.ed25519 || 0,
      type: 'Signature (EdDSA)',
      status: (keys.ed25519 || 0) > 0 ? 'hybrid-ready' : 'pending',
    },
    {
      current: 'SHA-256',
      target: 'SLH-DSA-128s',
      standard: 'FIPS 205',
      usage: null,
      type: 'Hash-based Signature',
      status: 'pending',
    },
    {
      current: 'ECDH (X25519)',
      target: 'X25519 + ML-KEM-768',
      standard: 'FIPS 203 Hybrid',
      usage: null,
      type: 'Hybrid Key Exchange',
      status: 'planned',
    },
  ];
}

/* ── Mosca risk data ─────────────────────────────────────── */

function buildMoscaMatrix(d) {
  if (!d) return [];
  const hndl = d.hndlStatus || 'OPEN';
  const hndlOpen = hndl === 'OPEN' || hndl === 'CRITICAL';
  // CRQC threat window = estimated years until CRQC is available
  const crqcWindow = 8; // conservative estimate ~2034

  return [
    {
      dataClass: 'KYC Documents',
      icon: <FileText size={14} />,
      shelfLife: 25,
      migrationTime: 3,
      crqcWindow,
      hndlOpen,
      riskScore: 25 + 3 > crqcWindow ? 'critical' : 'warning',
      rationale: 'Aadhaar, PAN, passport data retained for 25+ years under KYC AML norms.',
    },
    {
      dataClass: 'Loan Agreements',
      icon: <FileText size={14} />,
      shelfLife: 20,
      migrationTime: 3,
      crqcWindow,
      hndlOpen,
      riskScore: 20 + 3 > crqcWindow ? 'critical' : 'warning',
      rationale: 'Signed loan documents must remain verifiable for full tenure.',
    },
    {
      dataClass: 'Transaction Records',
      icon: <Lock size={14} />,
      shelfLife: 10,
      migrationTime: 2,
      crqcWindow,
      hndlOpen,
      riskScore: 10 + 2 > crqcWindow ? 'critical' : 'warning',
      rationale: 'NEFT/RTGS/IMPS records — 10-year regulatory retention.',
    },
    {
      dataClass: 'UPI Transactions',
      icon: <Clock size={14} />,
      shelfLife: 7,
      migrationTime: 2,
      crqcWindow,
      hndlOpen,
      riskScore: 7 + 2 > crqcWindow ? 'warning' : 'safe',
      rationale: 'High-volume, shorter retention but massive data footprint.',
    },
    {
      dataClass: 'Audit Logs',
      icon: <Shield size={14} />,
      shelfLife: 8,
      migrationTime: 1,
      crqcWindow,
      hndlOpen,
      riskScore: 8 + 1 > crqcWindow ? 'warning' : 'safe',
      rationale: 'CERT-In mandates 180-day rolling; RBI mandates 8-year archive.',
    },
    {
      dataClass: 'Session Keys',
      icon: <Lock size={14} />,
      shelfLife: 0,
      migrationTime: 1,
      crqcWindow,
      hndlOpen,
      riskScore: hndlOpen ? 'warning' : 'safe',
      rationale: 'Ephemeral — but HNDL harvesting still a risk if not forward-secret.',
    },
  ];
}

const riskColor = (r) =>
  r === 'critical' ? '#dc2626' : r === 'warning' ? '#f59e0b' : '#22c55e';

const riskBg = (r) =>
  r === 'critical' ? 'rgba(220,38,38,0.10)' : r === 'warning' ? 'rgba(245,158,11,0.10)' : 'rgba(34,197,94,0.10)';

const algoStatusColor = (s) =>
  s === 'migrated' ? '#22c55e'
    : s === 'hybrid-ready' ? '#00b4ff'
      : s === 'in-progress' ? '#f59e0b'
        : s === 'planned' ? '#8b5cf6'
          : '#dc2626';

const algoStatusLabel = (s) =>
  s === 'migrated' ? 'Migrated'
    : s === 'hybrid-ready' ? 'Hybrid Ready'
      : s === 'in-progress' ? 'In Progress'
        : s === 'planned' ? 'Planned'
          : 'Pending';

/* ── shared style fragments ──────────────────────────────── */

const sectionTitle = {
  fontSize: '0.7rem',
  color: 'var(--text-muted, #888)',
  fontFamily: 'var(--font-mono)',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  marginBottom: '1rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
};

const card = {
  background: 'var(--bg-surface, #111827)',
  border: '1px solid var(--border-color, rgba(255,255,255,0.08))',
  borderRadius: '10px',
  padding: '1rem',
  transition: 'border-color 0.2s, box-shadow 0.2s',
};

/* ── main component ──────────────────────────────────────── */

export default function ComplianceDashboard({ scanData }) {
  const [activeSection, setActiveSection] = useState('matrix');
  const [expandedReg, setExpandedReg] = useState(null);

  const regulations = evaluateRegulations(scanData);
  const algoMigration = buildAlgoMigration(scanData);
  const moscaData = buildMoscaMatrix(scanData);

  const complianceStats = {
    compliant: regulations.filter(r => r.status === STATUS.COMPLIANT).length,
    partial: regulations.filter(r => r.status === STATUS.PARTIAL).length,
    nonCompliant: regulations.filter(r => r.status === STATUS.NON_COMPLIANT).length,
  };

  const tabStyle = (key) => ({
    padding: '0.5rem 1.25rem',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    background: activeSection === key ? 'rgba(0,180,255,0.12)' : 'transparent',
    color: activeSection === key ? 'var(--accent-cyan, #00b4ff)' : 'var(--text-muted, #888)',
    border: 'none',
    borderBottom: activeSection === key
      ? '2px solid var(--accent-cyan, #00b4ff)'
      : '2px solid transparent',
    transition: 'all 0.2s',
    letterSpacing: '0.03em',
    whiteSpace: 'nowrap',
  });

  /* ── render ──────────────────────────────────────────────── */

  return (
    <div style={{ padding: 0 }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem',
      }}>
        <ShieldCheck size={20} style={{ color: 'var(--accent-cyan, #00b4ff)' }} />
        <h3 style={{
          fontSize: '1.1rem', fontWeight: 600,
          color: 'var(--text-primary, #fff)', margin: 0,
        }}>
          Regulatory Compliance Dashboard
        </h3>
      </div>

      {/* Summary badges */}
      <div style={{
        display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap',
      }}>
        {[
          { label: 'Compliant', count: complianceStats.compliant, color: '#22c55e' },
          { label: 'Partial', count: complianceStats.partial, color: '#f59e0b' },
          { label: 'Non-Compliant', count: complianceStats.nonCompliant, color: '#dc2626' },
        ].map(b => (
          <div key={b.label} style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.5rem 1rem',
            background: `${b.color}10`,
            border: `1px solid ${b.color}30`,
            borderRadius: '8px',
          }}>
            <span style={{
              fontSize: '1.4rem', fontWeight: 700,
              fontFamily: 'var(--font-mono)', color: b.color,
            }}>
              {b.count}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #888)' }}>
              {b.label}
            </span>
          </div>
        ))}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          padding: '0.5rem 1rem',
          background: 'rgba(0,180,255,0.06)',
          border: '1px solid rgba(0,180,255,0.2)',
          borderRadius: '8px',
          marginLeft: 'auto',
        }}>
          <span style={{
            fontSize: '1.4rem', fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            color: 'var(--accent-cyan, #00b4ff)',
          }}>
            {regulations.length}
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #888)' }}>
            Regulations Evaluated
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: 'flex', gap: '0.25rem', marginBottom: '1.5rem',
        borderBottom: '1px solid var(--border-color, rgba(255,255,255,0.08))',
        overflowX: 'auto',
      }}>
        <button style={tabStyle('matrix')} onClick={() => setActiveSection('matrix')}>
          Compliance Matrix
        </button>
        <button style={tabStyle('algo')} onClick={() => setActiveSection('algo')}>
          PQC Algorithm Adoption
        </button>
        <button style={tabStyle('mosca')} onClick={() => setActiveSection('mosca')}>
          Mosca Risk Matrix
        </button>
      </div>

      {/* ──────── TAB 1: Regulatory Compliance Matrix ──────── */}
      {activeSection === 'matrix' && (
        <div>
          <div style={sectionTitle}>
            <Shield size={14} style={{ color: 'var(--accent-cyan, #00b4ff)' }} />
            REGULATORY COMPLIANCE MATRIX
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {regulations.map((reg, idx) => {
              const isExpanded = expandedReg === idx;
              return (
                <div key={reg.id} style={{
                  ...card,
                  borderLeft: `3px solid ${statusColor(reg.status)}`,
                  cursor: 'pointer',
                  ...(isExpanded ? { boxShadow: `0 0 16px ${statusColor(reg.status)}15` } : {}),
                }}>
                  {/* Header row */}
                  <div
                    onClick={() => setExpandedReg(isExpanded ? null : idx)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.75rem',
                    }}
                  >
                    <StatusIcon status={reg.status} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: '0.88rem', fontWeight: 600,
                        color: 'var(--text-primary, #fff)',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}>
                        {reg.name}
                      </div>
                      <div style={{
                        fontSize: '0.7rem', color: 'var(--text-muted, #888)',
                        fontFamily: 'var(--font-mono)',
                      }}>
                        {reg.date}
                      </div>
                    </div>
                    <span style={{
                      padding: '3px 10px', borderRadius: '20px',
                      fontSize: '0.68rem', fontWeight: 700,
                      background: statusBg(reg.status),
                      color: statusColor(reg.status),
                      border: `1px solid ${statusBorder(reg.status)}`,
                      whiteSpace: 'nowrap',
                    }}>
                      {reg.status}
                    </span>
                  </div>

                  {/* Expanded detail */}
                  {isExpanded && (
                    <div style={{
                      marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem',
                      transition: 'all 0.2s',
                    }}>
                      {/* Requirements */}
                      <div>
                        <div style={{
                          fontSize: '0.68rem', color: 'var(--text-muted, #888)',
                          textTransform: 'uppercase', letterSpacing: '0.06em',
                          marginBottom: '0.4rem',
                        }}>
                          Key Requirements
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {reg.requirements.map((req, i) => (
                            <div key={i} style={{
                              display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
                              fontSize: '0.8rem', color: 'var(--text-secondary, #ccc)',
                              lineHeight: 1.45,
                            }}>
                              <span style={{
                                width: '5px', height: '5px', borderRadius: '50%',
                                background: 'var(--accent-cyan, #00b4ff)',
                                marginTop: '6px', flexShrink: 0,
                              }} />
                              {req}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Actions needed */}
                      <div style={{
                        padding: '0.75rem',
                        background: reg.status === STATUS.COMPLIANT
                          ? 'rgba(34,197,94,0.05)' : 'rgba(220,38,38,0.04)',
                        borderRadius: '8px',
                        border: `1px solid ${reg.status === STATUS.COMPLIANT
                          ? 'rgba(34,197,94,0.15)' : 'rgba(220,38,38,0.12)'}`,
                      }}>
                        <div style={{
                          fontSize: '0.68rem',
                          color: reg.status === STATUS.COMPLIANT ? '#22c55e' : '#dc2626',
                          textTransform: 'uppercase', letterSpacing: '0.06em',
                          marginBottom: '0.4rem', fontWeight: 600,
                        }}>
                          {reg.status === STATUS.COMPLIANT ? 'Maintenance Actions' : 'Remediation Required'}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {reg.actions.map((action, i) => (
                            <div key={i} style={{
                              display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
                              fontSize: '0.8rem', color: 'var(--text-secondary, #ccc)',
                              lineHeight: 1.45,
                            }}>
                              <ArrowRight size={12} color={statusColor(reg.status)}
                                style={{ marginTop: '3px', flexShrink: 0 }} />
                              {action}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ──────── TAB 2: Quantum-Safe Algorithm Adoption ──────── */}
      {activeSection === 'algo' && (
        <div>
          <div style={sectionTitle}>
            <Lock size={14} style={{ color: 'var(--accent-cyan, #00b4ff)' }} />
            QUANTUM-SAFE ALGORITHM ADOPTION STATUS
          </div>

          {/* Legend */}
          <div style={{
            display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap',
          }}>
            {['migrated', 'hybrid-ready', 'in-progress', 'planned', 'pending'].map(s => (
              <div key={s} style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                fontSize: '0.7rem', color: 'var(--text-muted, #888)',
              }}>
                <span style={{
                  width: '8px', height: '8px', borderRadius: '2px',
                  background: algoStatusColor(s),
                }} />
                {algoStatusLabel(s)}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {algoMigration.map((algo, i) => (
              <div key={i} style={{
                ...card,
                borderLeft: `3px solid ${algoStatusColor(algo.status)}`,
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  marginBottom: '0.65rem',
                }}>
                  <span style={{
                    fontSize: '0.65rem', color: 'var(--text-muted, #888)',
                    background: 'rgba(255,255,255,0.04)',
                    padding: '2px 8px', borderRadius: '4px',
                    fontFamily: 'var(--font-mono)',
                  }}>
                    {algo.type}
                  </span>
                  <span style={{
                    fontSize: '0.65rem', fontWeight: 700, marginLeft: 'auto',
                    padding: '2px 10px', borderRadius: '20px',
                    background: `${algoStatusColor(algo.status)}15`,
                    color: algoStatusColor(algo.status),
                    border: `1px solid ${algoStatusColor(algo.status)}30`,
                  }}>
                    {algoStatusLabel(algo.status).toUpperCase()}
                  </span>
                </div>

                {/* Migration arrow */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  flexWrap: 'wrap',
                }}>
                  {/* Current */}
                  <div style={{
                    flex: '1 1 140px',
                    padding: '0.65rem 0.85rem',
                    background: 'rgba(220,38,38,0.06)',
                    border: '1px solid rgba(220,38,38,0.15)',
                    borderRadius: '8px',
                    textAlign: 'center',
                  }}>
                    <div style={{
                      fontSize: '0.65rem', color: '#dc2626',
                      textTransform: 'uppercase', marginBottom: '0.2rem',
                      letterSpacing: '0.05em',
                    }}>
                      Current
                    </div>
                    <div style={{
                      fontSize: '0.95rem', fontWeight: 700,
                      color: 'var(--text-primary, #fff)',
                      fontFamily: 'var(--font-mono)',
                    }}>
                      {algo.current}
                    </div>
                    {algo.usage !== null && (
                      <div style={{
                        fontSize: '0.7rem', color: 'var(--text-muted, #888)',
                        marginTop: '0.15rem',
                      }}>
                        {algo.usage}% of endpoints
                      </div>
                    )}
                  </div>

                  {/* Arrow */}
                  <ArrowRight size={20} color="var(--accent-cyan, #00b4ff)" style={{ flexShrink: 0 }} />

                  {/* Target */}
                  <div style={{
                    flex: '1 1 140px',
                    padding: '0.65rem 0.85rem',
                    background: 'rgba(34,197,94,0.06)',
                    border: '1px solid rgba(34,197,94,0.15)',
                    borderRadius: '8px',
                    textAlign: 'center',
                  }}>
                    <div style={{
                      fontSize: '0.65rem', color: '#22c55e',
                      textTransform: 'uppercase', marginBottom: '0.2rem',
                      letterSpacing: '0.05em',
                    }}>
                      Target ({algo.standard})
                    </div>
                    <div style={{
                      fontSize: '0.95rem', fontWeight: 700,
                      color: 'var(--text-primary, #fff)',
                      fontFamily: 'var(--font-mono)',
                    }}>
                      {algo.target}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Key insight box */}
          <div style={{
            marginTop: '1.25rem', padding: '1rem',
            background: 'rgba(0,180,255,0.05)',
            border: '1px solid rgba(0,180,255,0.15)',
            borderRadius: '10px',
          }}>
            <div style={{
              fontSize: '0.7rem', color: 'var(--accent-cyan, #00b4ff)',
              textTransform: 'uppercase', fontWeight: 600,
              letterSpacing: '0.06em', marginBottom: '0.35rem',
            }}>
              NIST IR 8547 Timeline
            </div>
            <div style={{
              fontSize: '0.82rem', color: 'var(--text-secondary, #ccc)',
              lineHeight: 1.5,
            }}>
              NIST recommends deprecating RSA and ECDSA for new deployments by <strong style={{ color: 'var(--text-primary, #fff)' }}>2030</strong> and
              disallowing classical-only key establishment by <strong style={{ color: 'var(--text-primary, #fff)' }}>2035</strong>.
              Indian banks under RBI and NQM guidelines should aim to begin hybrid PQC deployment
              by <strong style={{ color: '#f59e0b' }}>FY 2026-27</strong>.
            </div>
          </div>
        </div>
      )}

      {/* ──────── TAB 3: Mosca's Theorem Risk Matrix ──────── */}
      {activeSection === 'mosca' && (
        <div>
          <div style={sectionTitle}>
            <AlertTriangle size={14} style={{ color: '#f59e0b' }} />
            DATA CLASSIFICATION RISK MATRIX (MOSCA&apos;S THEOREM)
          </div>

          {/* Mosca explanation */}
          <div style={{
            padding: '0.85rem 1rem', marginBottom: '1.25rem',
            background: 'rgba(245,158,11,0.06)',
            border: '1px solid rgba(245,158,11,0.18)',
            borderRadius: '10px',
            fontSize: '0.8rem', color: 'var(--text-secondary, #ccc)',
            lineHeight: 1.5,
          }}>
            <strong style={{ color: '#f59e0b' }}>Mosca&apos;s Theorem:</strong>{' '}
            If <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary, #fff)' }}>
              Shelf Life + Migration Time &gt; CRQC Window
            </span>, data is at risk of &quot;Harvest Now, Decrypt Later&quot; attacks.
            A CRQC threat window of ~8 years (est. 2034) is used as the conservative estimate.
          </div>

          {/* Risk cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {moscaData.map((item, i) => {
              const totalNeed = item.shelfLife + item.migrationTime;
              const barMax = Math.max(totalNeed, item.crqcWindow) + 4;
              const shelfPct = (item.shelfLife / barMax) * 100;
              const migPct = (item.migrationTime / barMax) * 100;
              const crqcPct = (item.crqcWindow / barMax) * 100;

              return (
                <div key={i} style={{
                  ...card,
                  borderLeft: `3px solid ${riskColor(item.riskScore)}`,
                }}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between',
                    alignItems: 'flex-start', marginBottom: '0.6rem',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ color: riskColor(item.riskScore) }}>{item.icon}</span>
                      <div>
                        <div style={{
                          fontSize: '0.88rem', fontWeight: 600,
                          color: 'var(--text-primary, #fff)',
                        }}>
                          {item.dataClass}
                        </div>
                        <div style={{
                          fontSize: '0.7rem', color: 'var(--text-muted, #888)',
                          marginTop: '1px',
                        }}>
                          {item.rationale}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      padding: '2px 8px', borderRadius: '4px',
                      fontSize: '0.65rem', fontWeight: 700,
                      textTransform: 'uppercase',
                      background: riskBg(item.riskScore),
                      color: riskColor(item.riskScore),
                      border: `1px solid ${riskColor(item.riskScore)}30`,
                      whiteSpace: 'nowrap',
                    }}>
                      {item.riskScore === 'critical' ? 'CRITICAL'
                        : item.riskScore === 'warning' ? 'AT RISK' : 'SAFE'}
                    </span>
                  </div>

                  {/* Stats row */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '0.5rem', marginBottom: '0.65rem',
                    fontSize: '0.75rem',
                  }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ color: 'var(--text-muted, #888)', fontSize: '0.65rem', marginBottom: '2px' }}>Shelf Life</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary, #fff)' }}>
                        {item.shelfLife} yr
                      </div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ color: 'var(--text-muted, #888)', fontSize: '0.65rem', marginBottom: '2px' }}>Migration</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#f59e0b' }}>
                        {item.migrationTime} yr
                      </div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ color: 'var(--text-muted, #888)', fontSize: '0.65rem', marginBottom: '2px' }}>CRQC Window</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-cyan, #00b4ff)' }}>
                        ~{item.crqcWindow} yr
                      </div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ color: 'var(--text-muted, #888)', fontSize: '0.65rem', marginBottom: '2px' }}>HNDL</div>
                      <div style={{
                        fontFamily: 'var(--font-mono)', fontWeight: 700,
                        color: item.hndlOpen ? '#dc2626' : '#22c55e',
                      }}>
                        {item.hndlOpen ? 'OPEN' : 'CLOSED'}
                      </div>
                    </div>
                  </div>

                  {/* Timeline bar visualization */}
                  <div style={{
                    position: 'relative', height: '28px',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: '6px', overflow: 'hidden',
                  }}>
                    {/* Shelf life bar */}
                    <div style={{
                      position: 'absolute', left: 0, top: 0, bottom: 0,
                      width: `${shelfPct}%`,
                      background: `${riskColor(item.riskScore)}25`,
                      borderRight: `1px solid ${riskColor(item.riskScore)}50`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'width 0.4s ease',
                    }}>
                      {shelfPct > 15 && (
                        <span style={{
                          fontSize: '0.6rem', color: riskColor(item.riskScore),
                          fontFamily: 'var(--font-mono)', fontWeight: 600,
                        }}>
                          Shelf {item.shelfLife}yr
                        </span>
                      )}
                    </div>
                    {/* Migration bar */}
                    <div style={{
                      position: 'absolute', left: `${shelfPct}%`, top: 0, bottom: 0,
                      width: `${migPct}%`,
                      background: 'rgba(245,158,11,0.20)',
                      borderRight: '1px solid rgba(245,158,11,0.4)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.4s ease',
                    }}>
                      {migPct > 8 && (
                        <span style={{
                          fontSize: '0.6rem', color: '#f59e0b',
                          fontFamily: 'var(--font-mono)', fontWeight: 600,
                        }}>
                          +{item.migrationTime}yr
                        </span>
                      )}
                    </div>
                    {/* CRQC threshold line */}
                    <div style={{
                      position: 'absolute', left: `${crqcPct}%`, top: 0, bottom: 0,
                      width: '2px',
                      background: 'var(--accent-cyan, #00b4ff)',
                      boxShadow: '0 0 6px rgba(0,180,255,0.4)',
                      zIndex: 2,
                    }} />
                    {/* CRQC label */}
                    <div style={{
                      position: 'absolute',
                      left: `${Math.min(crqcPct + 1, 85)}%`,
                      top: '50%', transform: 'translateY(-50%)',
                      fontSize: '0.58rem',
                      color: 'var(--accent-cyan, #00b4ff)',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                      zIndex: 3,
                    }}>
                      CRQC ~{item.crqcWindow}yr
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary insight */}
          <div style={{
            marginTop: '1.25rem', padding: '1rem',
            background: 'rgba(220,38,38,0.05)',
            border: '1px solid rgba(220,38,38,0.15)',
            borderRadius: '10px',
          }}>
            <div style={{
              fontSize: '0.7rem', color: '#dc2626',
              textTransform: 'uppercase', fontWeight: 600,
              letterSpacing: '0.06em', marginBottom: '0.35rem',
            }}>
              HNDL Risk Summary
            </div>
            <div style={{
              fontSize: '0.82rem', color: 'var(--text-secondary, #ccc)',
              lineHeight: 1.5,
            }}>
              {moscaData.filter(m => m.riskScore === 'critical').length} data classes
              exceed the CRQC threat window and are <strong style={{ color: '#dc2626' }}>actively vulnerable</strong> to
              Harvest Now, Decrypt Later attacks.
              {scanData?.hndlStatus === 'CRITICAL' && (
                <span style={{ color: '#dc2626' }}>
                  {' '}HNDL status is CRITICAL — immediate action required per CERT-In guidelines.
                </span>
              )}
              {' '}Priority migration should focus on KYC and Loan data with 20-25 year shelf lives.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
