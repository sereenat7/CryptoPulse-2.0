import { useState, useEffect } from 'react';
import { Zap, AlertTriangle, Shield, DollarSign, Clock, ChevronDown, ChevronRight } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function QuantumSimulation({ scanId }) {
  const [simData, setSimData] = useState(null);
  const [rcaData, setRcaData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('simulation');
  const [expandedRCA, setExpandedRCA] = useState(null);

  useEffect(() => {
    if (!scanId) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [simResp, rcaResp] = await Promise.all([
          fetch(`${API_BASE}/api/scan/${scanId}/quantum-simulation`),
          fetch(`${API_BASE}/api/scan/${scanId}/root-cause-analysis`),
        ]);
        if (simResp.ok) setSimData(await simResp.json());
        if (rcaResp.ok) setRcaData(await rcaResp.json());
      } catch { /* backend unavailable */ }
      setLoading(false);
    };
    fetchData();
  }, [scanId]);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
        <Zap size={24} className="animate-pulse" style={{ opacity: 0.5 }} />
        <div style={{ fontSize: '0.85rem', marginTop: '0.5rem' }}>Running quantum threat simulation...</div>
      </div>
    );
  }

  if (!simData && !rcaData) return null;

  const sevColor = (s) => s === 'critical' ? '#ef4444' : s === 'high' ? '#f97316' : s === 'medium' ? '#f59e0b' : '#22c55e';

  const tabStyle = (t) => ({
    padding: '0.5rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
    background: activeTab === t ? 'rgba(0,180,255,0.12)' : 'transparent',
    color: activeTab === t ? 'var(--accent-cyan)' : 'var(--text-muted)',
    border: 'none', borderBottom: activeTab === t ? '2px solid var(--accent-cyan)' : '2px solid transparent',
    transition: 'all 0.2s', letterSpacing: '0.03em',
  });

  return (
    <div>
      <div style={{
        color: 'var(--text-muted)', fontSize: '0.7rem', fontFamily: 'var(--font-mono)',
        marginBottom: '1rem', letterSpacing: '0.06em', textTransform: 'uppercase',
        display: 'flex', alignItems: 'center', gap: '0.5rem',
      }}>
        <Zap size={14} style={{ color: 'var(--accent-cyan)' }} /> QUANTUM THREAT INTELLIGENCE ENGINE
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)' }}>
        <button style={tabStyle('simulation')} onClick={() => setActiveTab('simulation')}>Attack Simulation</button>
        <button style={tabStyle('rca')} onClick={() => setActiveTab('rca')}>Root Cause Analysis</button>
        <button style={tabStyle('timeline')} onClick={() => setActiveTab('timeline')}>Decryption Timeline</button>
        <button style={tabStyle('financial')} onClick={() => setActiveTab('financial')}>Financial Impact</button>
      </div>

      {/* Attack Simulation Tab */}
      {activeTab === 'simulation' && simData && (
        <div>
          {/* Urgency Banner */}
          <div style={{
            padding: '1rem', marginBottom: '1.25rem', borderRadius: '10px',
            background: simData.migration_urgency.score >= 70 ? 'rgba(239,68,68,0.1)' : simData.migration_urgency.score >= 50 ? 'rgba(249,115,22,0.1)' : 'rgba(34,197,94,0.1)',
            border: `1px solid ${simData.migration_urgency.score >= 70 ? 'rgba(239,68,68,0.3)' : simData.migration_urgency.score >= 50 ? 'rgba(249,115,22,0.3)' : 'rgba(34,197,94,0.3)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Migration Urgency</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: simData.migration_urgency.score >= 70 ? '#ef4444' : simData.migration_urgency.score >= 50 ? '#f97316' : '#22c55e' }}>
                {simData.migration_urgency.label}
              </div>
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: simData.migration_urgency.score >= 70 ? '#ef4444' : simData.migration_urgency.score >= 50 ? '#f97316' : '#22c55e' }}>
              {simData.migration_urgency.score}
            </div>
          </div>

          {/* Attack Vectors */}
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {simData.attack_vectors.map((av, i) => (
              <div key={i} style={{
                padding: '1rem', background: 'var(--bg-main)', borderRadius: '10px',
                border: `1px solid ${av.status === 'active' || av.status === 'vulnerable' ? 'rgba(239,68,68,0.3)' : 'var(--border-color)'}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{av.vector}</div>
                  <span style={{
                    padding: '2px 8px', borderRadius: '6px', fontSize: '0.65rem', fontWeight: 700,
                    background: av.status === 'active' ? 'rgba(239,68,68,0.2)' : av.status === 'vulnerable' ? 'rgba(249,115,22,0.2)' : 'rgba(34,197,94,0.15)',
                    color: av.status === 'active' ? '#ef4444' : av.status === 'vulnerable' ? '#f97316' : '#22c55e',
                    textTransform: 'uppercase',
                  }}>{av.status}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>{av.target}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', fontSize: '0.75rem' }}>
                  <div><span style={{ color: 'var(--text-muted)' }}>Classical: </span><span style={{ color: '#22c55e', fontFamily: 'var(--font-mono)' }}>{av.classical_time}</span></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Quantum: </span><span style={{ color: '#ef4444', fontFamily: 'var(--font-mono)' }}>{av.quantum_time}</span></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Qubits: </span><span style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>{av.quantum_resource}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Root Cause Analysis Tab */}
      {activeTab === 'rca' && rcaData && (
        <div>
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ padding: '0.5rem 1rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#ef4444' }}>{rcaData.critical_count}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Critical</div>
            </div>
            <div style={{ padding: '0.5rem 1rem', background: 'rgba(249,115,22,0.1)', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f97316' }}>{rcaData.high_count}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>High</div>
            </div>
            <div style={{ padding: '0.5rem 1rem', background: 'rgba(0,180,255,0.1)', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{rcaData.total_root_causes}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Total</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {rcaData.root_causes.map((rca, i) => (
              <div key={rca.id} style={{
                background: 'var(--bg-main)', borderRadius: '10px',
                border: `1px solid ${rca.severity === 'critical' ? 'rgba(239,68,68,0.25)' : 'var(--border-color)'}`,
                overflow: 'hidden',
              }}>
                <button
                  onClick={() => setExpandedRCA(expandedRCA === i ? null : i)}
                  style={{
                    width: '100%', padding: '0.85rem 1rem', background: 'none', border: 'none',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.75rem',
                    color: 'var(--text-primary)', textAlign: 'left',
                  }}
                >
                  <span style={{
                    width: '8px', height: '8px', borderRadius: '50%',
                    background: sevColor(rca.severity), flexShrink: 0,
                  }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{rca.title}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', gap: '0.75rem', marginTop: '2px' }}>
                      <span>{rca.category}</span>
                      <span style={{ color: sevColor(rca.severity) }}>{rca.severity.toUpperCase()}</span>
                      <span><Clock size={10} /> {rca.timeline}</span>
                    </div>
                  </div>
                  {expandedRCA === i ? <ChevronDown size={16} color="var(--text-muted)" /> : <ChevronRight size={16} color="var(--text-muted)" />}
                </button>

                {expandedRCA === i && (
                  <div style={{ padding: '0 1rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Root Cause</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rca.root_cause}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Impact</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rca.impact}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#ef4444', textTransform: 'uppercase', marginBottom: '0.25rem' }}>HNDL Exposure</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rca.hndl_exposure}</div>
                    </div>
                    <div style={{ padding: '0.75rem', background: 'rgba(0,255,148,0.05)', borderRadius: '8px', border: '1px solid rgba(0,255,148,0.15)' }}>
                      <div style={{ fontSize: '0.7rem', color: '#00ff94', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Remediation</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rca.remediation}</div>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      Regulation: <span style={{ color: 'var(--accent-cyan)' }}>{rca.regulation}</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Decryption Timeline Tab */}
      {activeTab === 'timeline' && simData && (
        <div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Shows when harvested data becomes decryptable under each CRQC arrival scenario.
          </div>

          {/* CRQC Scenarios */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1.25rem' }}>
            {simData.crqc_scenarios.map((s, i) => (
              <div key={i} style={{
                padding: '0.75rem', textAlign: 'center', borderRadius: '8px',
                background: s.name.includes('Worst') ? 'rgba(239,68,68,0.08)' : s.name.includes('Accelerated') ? 'rgba(249,115,22,0.08)' : s.name.includes('Baseline') ? 'rgba(0,180,255,0.08)' : 'rgba(34,197,94,0.08)',
                border: `1px solid ${s.name.includes('Worst') ? 'rgba(239,68,68,0.2)' : s.name.includes('Accelerated') ? 'rgba(249,115,22,0.2)' : s.name.includes('Baseline') ? 'rgba(0,180,255,0.2)' : 'rgba(34,197,94,0.2)'}`,
              }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{s.crqc_year}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>{s.name}</div>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', opacity: 0.7 }}>{s.probability}</div>
              </div>
            ))}
          </div>

          {/* Data class timeline grid */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ textAlign: 'left', padding: '0.5rem', color: 'var(--text-muted)', fontWeight: 600 }}>Data Class</th>
                  <th style={{ textAlign: 'center', padding: '0.5rem', color: 'var(--text-muted)', fontWeight: 600 }}>Shelf Life</th>
                  {simData.crqc_scenarios.map(s => (
                    <th key={s.name} style={{ textAlign: 'center', padding: '0.5rem', color: 'var(--text-muted)', fontWeight: 600 }}>{s.crqc_year}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {['loanSignatures', 'kycDocuments', 'transactionRecords', 'upiTransactions', 'auditLogs', 'sessionKeys'].map(dcKey => {
                  const rows = simData.decryption_timeline.filter(r => r.data_class_key === dcKey);
                  if (rows.length === 0) return null;
                  return (
                    <tr key={dcKey} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '0.6rem 0.5rem', color: 'var(--text-primary)', fontWeight: 500 }}>{rows[0].data_class}</td>
                      <td style={{ padding: '0.6rem 0.5rem', textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{rows[0].shelf_life_years}yr</td>
                      {rows.map((r, i) => (
                        <td key={i} style={{ padding: '0.6rem 0.5rem', textAlign: 'center' }}>
                          {r.harvestable ? (
                            <span style={{
                              padding: '2px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 600,
                              background: r.risk_level === 'critical' ? 'rgba(239,68,68,0.15)' : 'rgba(249,115,22,0.15)',
                              color: r.risk_level === 'critical' ? '#ef4444' : '#f97316',
                            }}>{r.years_of_exposure}yr exposed</span>
                          ) : (
                            <span style={{ color: '#22c55e', fontSize: '0.72rem' }}>SAFE</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Financial Impact Tab */}
      {activeTab === 'financial' && simData && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ padding: '1.25rem', background: 'rgba(239,68,68,0.06)', borderRadius: '12px', border: '1px solid rgba(239,68,68,0.15)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Estimated Breach Cost</div>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: '#ef4444', fontFamily: 'var(--font-mono)' }}>
                {simData.financial_impact.total_breach_cost_crore} Cr
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {simData.financial_impact.estimated_records_at_risk.toLocaleString()} records at risk
              </div>
            </div>
            <div style={{ padding: '1.25rem', background: 'rgba(249,115,22,0.06)', borderRadius: '12px', border: '1px solid rgba(249,115,22,0.15)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Regulatory Fines</div>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: '#f97316', fontFamily: 'var(--font-mono)' }}>
                {simData.financial_impact.regulatory_fines_crore} Cr
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                RBI + CERT-In penalties
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Cost per record (INR)</span>
              <span style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{simData.financial_impact.cost_per_record_inr.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Reputation Impact</span>
              <span style={{
                color: simData.financial_impact.reputation_impact === 'severe' ? '#ef4444' : simData.financial_impact.reputation_impact === 'moderate' ? '#f59e0b' : '#22c55e',
                fontWeight: 600, fontSize: '0.82rem', textTransform: 'uppercase',
              }}>{simData.financial_impact.reputation_impact}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Cyber Insurance</span>
              <span style={{ color: '#f59e0b', fontSize: '0.82rem' }}>{simData.financial_impact.insurance_coverage}</span>
            </div>
          </div>

          {/* Urgency factors */}
          <div style={{ marginTop: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Risk Factors Contributing to Urgency Score ({simData.migration_urgency.score}/100)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {simData.migration_urgency.factors.map((f, i) => (
                <span key={i} style={{
                  padding: '4px 10px', borderRadius: '20px', fontSize: '0.72rem',
                  background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)',
                  color: '#ef4444',
                }}>{f}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
