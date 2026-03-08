import { useState } from 'react';
import { CheckCircle2, Circle, Clock, AlertTriangle, Shield, Zap } from 'lucide-react';

const phases = [
  {
    id: 1, name: 'Immediate', timeline: '0-3 months', color: '#ef4444', icon: <AlertTriangle size={18} />,
    description: 'Critical vulnerabilities requiring immediate attention',
  },
  {
    id: 2, name: 'Short-term', timeline: '3-6 months', color: '#f59e0b', icon: <Clock size={18} />,
    description: 'Protocol upgrades and key algorithm migration',
  },
  {
    id: 3, name: 'Medium-term', timeline: '6-18 months', color: '#3b82f6', icon: <Shield size={18} />,
    description: 'PQC pilot deployment and vendor assessment',
  },
  {
    id: 4, name: 'Long-term', timeline: '18-36 months', color: '#22c55e', icon: <Zap size={18} />,
    description: 'Full PQC migration and continuous monitoring',
  },
];

function buildItems(scanData) {
  if (!scanData) return {};
  const items = { 1: [], 2: [], 3: [], 4: [] };
  const tls = scanData.tlsVersions || {};
  const keys = scanData.keyAlgorithms || {};
  const deprecated = scanData.deprecatedFeatures || [];
  const vendors = scanData.vendors || [];
  const _bankQms = scanData.bankQms || 0;
  const hndl = scanData.hndlStatus;

  // Phase 1: Immediate
  deprecated.forEach(feat => {
    items[1].push({ text: `Remove deprecated: ${feat}`, done: false, source: 'NIST' });
  });
  if (tls.tls11 > 0) {
    items[1].push({ text: 'Disable TLS 1.0/1.1 on all endpoints', done: false, source: 'PCI DSS' });
  }
  if (hndl === 'OPEN' || hndl === 'CRITICAL') {
    items[1].push({ text: 'Initiate HNDL risk mitigation for long-lived data', done: false, source: 'RBI' });
  }
  vendors.filter(v => v.tier === 'critical').forEach(v => {
    items[1].push({ text: `Audit critical vendor: ${v.name} (QMS ${v.qms})`, done: false, source: 'RBI' });
  });
  if (items[1].length === 0) {
    items[1].push({ text: 'No critical issues detected', done: true, source: 'CryptoPulse' });
  }

  // Phase 2: Short-term
  if (tls.tls13 < 100) {
    items[2].push({ text: `Upgrade remaining ${100 - (tls.tls13 || 0)}% endpoints to TLS 1.3`, done: tls.tls13 >= 100, source: 'NIST' });
  }
  if (keys.rsa2048 > 0) {
    items[2].push({ text: `Migrate ${keys.rsa2048}% RSA-2048 endpoints to ECDSA P-384+`, done: false, source: 'NIST IR 8547' });
  }
  items[2].push({ text: 'Generate and submit CBOM to CERT-In', done: true, source: 'India NQM' });
  items[2].push({ text: 'Establish cryptographic inventory monitoring', done: false, source: 'RBI' });

  // Phase 3: Medium-term
  items[3].push({ text: 'Deploy hybrid PQC (ML-KEM + X25519) in staging', done: false, source: 'NIST FIPS 203' });
  items[3].push({ text: 'Evaluate PQC certificate support (ML-DSA)', done: false, source: 'NIST FIPS 204' });
  vendors.filter(v => v.tier === 'at-risk' || v.tier === 'challenging').forEach(v => {
    items[3].push({ text: `Vendor PQC assessment: ${v.name}`, done: false, source: 'RBI' });
  });
  items[3].push({ text: 'Board-approved quantum migration policy', done: false, source: 'RBI' });

  // Phase 4: Long-term
  items[4].push({ text: 'Full ML-KEM (FIPS 203) deployment for key exchange', done: false, source: 'NIST' });
  items[4].push({ text: 'ML-DSA (FIPS 204) for digital signatures', done: false, source: 'NIST' });
  items[4].push({ text: 'SLH-DSA (FIPS 205) for hash-based signatures', done: false, source: 'NIST' });
  items[4].push({ text: 'Continuous quantum readiness monitoring', done: false, source: 'CryptoPulse' });
  items[4].push({ text: 'Annual re-certification scan', done: false, source: 'RBI' });

  return items;
}

export default function RemediationTimeline({ scanData }) {
  const [expandedPhase, setExpandedPhase] = useState(1);
  const items = buildItems(scanData);

  const getPhaseStatus = (phaseId) => {
    const phaseItems = items[phaseId] || [];
    if (phaseItems.length === 0) return 'empty';
    if (phaseItems.every(i => i.done)) return 'complete';
    if (phaseItems.some(i => i.done)) return 'in-progress';
    return 'not-started';
  };

  return (
    <div style={{ padding: '0' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem',
      }}>
        <Shield size={20} style={{ color: 'var(--accent-cyan, #00b4ff)' }} />
        <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary, #fff)', margin: 0 }}>
          PQC Migration Roadmap
        </h3>
      </div>

      <div style={{ position: 'relative', paddingLeft: '32px' }}>
        {/* Vertical timeline line */}
        <div style={{
          position: 'absolute', left: '14px', top: '0', bottom: '0',
          width: '2px', background: 'rgba(255,255,255,0.08)',
        }} />

        {phases.map((phase) => {
          const status = getPhaseStatus(phase.id);
          const isExpanded = expandedPhase === phase.id;
          const phaseItems = items[phase.id] || [];

          return (
            <div key={phase.id} style={{ marginBottom: '1.25rem', position: 'relative' }}>
              {/* Timeline dot */}
              <div style={{
                position: 'absolute', left: '-25px', top: '6px',
                width: '12px', height: '12px', borderRadius: '50%',
                background: status === 'complete' ? '#22c55e' : phase.color,
                border: '2px solid var(--bg-main, #0a0a1a)',
                boxShadow: `0 0 8px ${phase.color}40`,
              }} />

              {/* Phase header */}
              <div
                onClick={() => setExpandedPhase(isExpanded ? null : phase.id)}
                style={{
                  cursor: 'pointer', padding: '12px 16px',
                  background: isExpanded ? 'rgba(255,255,255,0.04)' : 'transparent',
                  border: `1px solid ${isExpanded ? phase.color + '40' : 'rgba(255,255,255,0.06)'}`,
                  borderLeft: `3px solid ${phase.color}`,
                  borderRadius: '8px',
                  transition: 'all 0.2s',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ color: phase.color }}>{phase.icon}</span>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary, #fff)' }}>
                        Phase {phase.id}: {phase.name}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #888)', fontFamily: 'var(--font-mono)' }}>
                        {phase.timeline}
                      </div>
                    </div>
                  </div>
                  <div style={{
                    fontSize: '0.7rem', fontWeight: 600, padding: '3px 10px',
                    borderRadius: '20px',
                    background: status === 'complete' ? 'rgba(34,197,94,0.15)' :
                                status === 'in-progress' ? 'rgba(245,158,11,0.15)' : 'rgba(255,255,255,0.05)',
                    color: status === 'complete' ? '#22c55e' :
                           status === 'in-progress' ? '#f59e0b' : 'var(--text-muted, #888)',
                  }}>
                    {status === 'complete' ? 'Complete' : status === 'in-progress' ? 'In Progress' : 'Not Started'}
                  </div>
                </div>

                {/* Expanded items */}
                {isExpanded && (
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #888)', marginBottom: '4px' }}>
                      {phase.description}
                    </div>
                    {phaseItems.map((item, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'flex-start', gap: '8px',
                        padding: '8px 12px',
                        background: item.done ? 'rgba(34,197,94,0.06)' : 'rgba(255,255,255,0.02)',
                        borderRadius: '6px',
                        border: `1px solid ${item.done ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.04)'}`,
                      }}>
                        {item.done
                          ? <CheckCircle2 size={16} color="#22c55e" style={{ marginTop: '1px', flexShrink: 0 }} />
                          : <Circle size={16} color="#555" style={{ marginTop: '1px', flexShrink: 0 }} />}
                        <div style={{ flex: 1, fontSize: '0.8rem', color: 'var(--text-primary, #eee)', lineHeight: 1.4 }}>
                          {item.text}
                        </div>
                        <span style={{
                          fontSize: '0.65rem', color: 'var(--text-muted, #666)',
                          background: 'rgba(255,255,255,0.04)', padding: '2px 6px',
                          borderRadius: '4px', whiteSpace: 'nowrap', flexShrink: 0,
                        }}>
                          {item.source}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
