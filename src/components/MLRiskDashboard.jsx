import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { Shield, AlertTriangle, CheckCircle, XCircle, Brain, GitBranch } from 'lucide-react';

const RISK_COLORS = {
  Critical: '#ef4444',
  High: '#f97316',
  Medium: '#eab308',
  Low: '#22c55e',
};

const PQC_BADGE_STYLES = {
  'Non-PQC Ready': { bg: '#fef2f2', border: '#ef4444', text: '#991b1b', icon: XCircle },
  'PQC Ready': { bg: '#fefce8', border: '#eab308', text: '#854d0e', icon: AlertTriangle },
  'Fully Quantum Safe': { bg: '#f0fdf4', border: '#22c55e', text: '#166534', icon: CheckCircle },
};

export default function MLRiskDashboard({ scanId, mlRisk, scanResults }) {
  const [vendorData, setVendorData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Fetch vendor dependencies
  useEffect(() => {
    if (!scanId) return;
    setLoading(true);
    fetch(`/api/inventory/vendors/${scanId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { setVendorData(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [scanId]);

  if (!mlRisk || mlRisk.error) {
    return (
      <div style={{ padding: '1.5rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#888' }}>
          <Brain size={20} />
          <span>ML risk prediction unavailable</span>
        </div>
      </div>
    );
  }

  const pqcLabel = mlRisk.pqc_label || 'Non-PQC Ready';
  const badgeStyle = PQC_BADGE_STYLES[pqcLabel] || PQC_BADGE_STYLES['Non-PQC Ready'];
  const BadgeIcon = badgeStyle.icon;

  // Feature importance data for bar chart
  const featureData = Object.entries(mlRisk.feature_importances || {})
    .map(([name, value]) => ({
      name: name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      importance: Math.round(value * 100),
      fullName: name,
    }))
    .sort((a, b) => b.importance - a.importance);

  // Risk probability data for pie chart
  const probData = Object.entries(mlRisk.risk_probabilities || {}).map(([label, prob]) => ({
    name: label,
    value: Math.round(prob * 100),
    color: RISK_COLORS[label] || '#666',
  }));

  const explanation = mlRisk.explanation || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* PQC Label Badge */}
      <div style={{
        padding: '1.5rem', borderRadius: '12px',
        background: badgeStyle.bg, border: `2px solid ${badgeStyle.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <BadgeIcon size={32} color={badgeStyle.border} />
          <div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: badgeStyle.text }}>{pqcLabel}</div>
            <div style={{ fontSize: '0.9rem', color: badgeStyle.text, opacity: 0.8 }}>
              {explanation.summary || `Risk: ${mlRisk.risk_label}`}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: badgeStyle.text }}>
            {mlRisk.risk_score}
          </div>
          <div style={{ fontSize: '0.75rem', color: badgeStyle.text, opacity: 0.7 }}>ML Risk Score</div>
        </div>
      </div>

      {/* Risk Probabilities + Feature Importances */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem' }}>

        {/* Risk Class Probabilities */}
        <div style={{ padding: '1.25rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
          <h3 style={{ color: '#fff', marginBottom: '1rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Shield size={16} /> Risk Classification
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={probData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2}>
                {probData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(val) => `${val}%`} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {probData.map(d => (
              <span key={d.name} style={{
                padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem',
                background: d.color + '22', color: d.color, border: `1px solid ${d.color}44`
              }}>
                {d.name}: {d.value}%
              </span>
            ))}
          </div>
          <div style={{ marginTop: '0.75rem', fontSize: '0.75rem', color: '#888' }}>
            Model: {mlRisk.model_version} | Confidence: {Math.round((mlRisk.confidence || 0) * 100)}%
          </div>
        </div>

        {/* Feature Importances */}
        <div style={{ padding: '1.25rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
          <h3 style={{ color: '#fff', marginBottom: '1rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Brain size={16} /> Feature Importances (SHAP)
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={featureData} layout="vertical" margin={{ left: 120 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis type="number" domain={[0, 'auto']} tick={{ fill: '#888', fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={{ fill: '#ccc', fontSize: 11 }} width={115} />
              <Tooltip formatter={(val) => `${val}%`} contentStyle={{ background: '#1a1a2e', border: '1px solid #444' }} />
              <Bar dataKey="importance" fill="#6366f1" radius={[0, 4, 4, 0]}>
                {featureData.map((entry, i) => (
                  <Cell key={i} fill={i < 3 ? '#f97316' : '#6366f1'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Risk Factors & Recommendations */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
        <div style={{ padding: '1.25rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
          <h3 style={{ color: '#ef4444', marginBottom: '0.75rem', fontSize: '1rem' }}>Risk Factors</h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {(explanation.risk_factors || []).map((f, i) => (
              <li key={i} style={{ padding: '0.4rem 0', color: '#ccc', fontSize: '0.85rem', borderBottom: '1px solid #222' }}>
                <AlertTriangle size={12} style={{ display: 'inline', marginRight: '0.5rem', color: '#f97316' }} />
                {f}
              </li>
            ))}
            {(!explanation.risk_factors || explanation.risk_factors.length === 0) && (
              <li style={{ color: '#22c55e', fontSize: '0.85rem' }}>No critical risk factors detected</li>
            )}
          </ul>
        </div>

        <div style={{ padding: '1.25rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
          <h3 style={{ color: '#22c55e', marginBottom: '0.75rem', fontSize: '1rem' }}>Recommendations</h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {(explanation.recommendations || []).map((r, i) => (
              <li key={i} style={{ padding: '0.4rem 0', color: '#ccc', fontSize: '0.85rem', borderBottom: '1px solid #222' }}>
                <CheckCircle size={12} style={{ display: 'inline', marginRight: '0.5rem', color: '#22c55e' }} />
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Vendor Dependency Panel */}
      {vendorData && vendorData.vendors && vendorData.vendors.length > 0 && (
        <div style={{ padding: '1.25rem', background: '#1a1a2e', borderRadius: '12px', border: '1px solid #333' }}>
          <h3 style={{ color: '#fff', marginBottom: '1rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <GitBranch size={16} /> Vendor Dependencies
            <span style={{ fontSize: '0.75rem', color: '#888', fontWeight: 400, marginLeft: 'auto' }}>
              {vendorData.vendor_count} vendors | {vendorData.critical_vendor_count} critical | {vendorData.crypto_blocker_count} crypto blockers
            </span>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {vendorData.vendors.map((v, i) => (
              <div key={i} style={{
                padding: '0.75rem', borderRadius: '8px', background: '#0d0d1a',
                border: `1px solid ${v.crypto_blocker ? '#ef444466' : '#333'}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#fff', fontWeight: 600, fontSize: '0.85rem' }}>{v.vendor_name}</span>
                  <span style={{
                    padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.65rem',
                    background: v.criticality === 'critical' ? '#ef444422' : v.criticality === 'high' ? '#f9731622' : '#33333366',
                    color: v.criticality === 'critical' ? '#ef4444' : v.criticality === 'high' ? '#f97316' : '#888',
                  }}>
                    {v.criticality}
                  </span>
                </div>
                <div style={{ color: '#888', fontSize: '0.75rem', marginTop: '0.3rem' }}>{v.service_type}</div>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.65rem', color: '#6366f1', background: '#6366f122', padding: '0.1rem 0.3rem', borderRadius: '3px' }}>
                    {v.integration_type}
                  </span>
                  {v.crypto_blocker && (
                    <span style={{ fontSize: '0.65rem', color: '#ef4444', background: '#ef444422', padding: '0.1rem 0.3rem', borderRadius: '3px' }}>
                      Crypto Blocker
                    </span>
                  )}
                  <span style={{ fontSize: '0.65rem', color: '#888' }}>
                    Confidence: {Math.round(v.confidence * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NIST Standards Alignment */}
      <div style={{ padding: '1rem', background: '#0d0d1a', borderRadius: '8px', border: '1px solid #222' }}>
        <div style={{ fontSize: '0.75rem', color: '#888', display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
          <span>FIPS 203: ML-KEM</span>
          <span>FIPS 204: ML-DSA</span>
          <span>FIPS 205: SLH-DSA</span>
          <span>NIST IR 8547: PQC Transition</span>
          <span>IETF Hybrid TLS: X25519MLKEM768</span>
        </div>
      </div>
    </div>
  );
}
