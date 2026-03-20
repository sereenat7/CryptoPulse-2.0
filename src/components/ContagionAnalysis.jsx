import { useState, useMemo, useCallback } from 'react';
import {
  Network, AlertTriangle, Shield, Zap, Building2,
  TrendingDown, Target, ChevronDown, ChevronRight, Users
} from 'lucide-react';

// ── Theme ────────────────────────────────────────────────────────────────────
const T = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHover: '#FAFAFA',
  border: 'rgba(0,0,0,0.15)',
  borderGlow: 'rgba(220,38,38,0.35)',
  red: '#ef4444',
  redGlow: 'rgba(239,68,68,0.3)',
  orange: '#f97316',
  amber: '#f59e0b',
  cyan: '#06b6d4',
  cyanGlow: 'rgba(6,182,212,0.2)',
  green: '#22c55e',
  textPrimary: '#111111',
  textMuted: '#666666',
  textDim: '#888888',
  mono: "'JetBrains Mono', 'Fira Code', monospace",
};

// ── Indian banking ecosystem mock data ───────────────────────────────────────
const INDIAN_BANKS = [
  'PNB', 'SBI', 'BOB', 'Canara Bank', 'Union Bank', 'IOB', 'HDFC', 'ICICI',
  'Axis Bank', 'Kotak', 'Yes Bank', 'IndusInd', 'Federal Bank', 'RBL Bank',
  'IDBI Bank', 'UCO Bank', 'Bank of Maharashtra', 'Central Bank', 'PSB', 'Indian Bank',
];

const VENDOR_ROLES = {
  'Payment Gateway': { weight: 10, icon: '₹', records: 45_00_000, color: T.red },
  'Core Banking': { weight: 9, icon: '🏦', records: 80_00_000, color: T.red },
  'Authentication': { weight: 9, icon: '🔐', records: 60_00_000, color: T.red },
  'UPI Processor': { weight: 10, icon: '📱', records: 100_00_000, color: T.red },
  'Card Network': { weight: 8, icon: '💳', records: 30_00_000, color: T.orange },
  'SWIFT Gateway': { weight: 9, icon: '🌐', records: 5_00_000, color: T.red },
  'KYC Provider': { weight: 7, icon: '🪪', records: 25_00_000, color: T.orange },
  'HSM Provider': { weight: 8, icon: '🔑', records: 15_00_000, color: T.orange },
  'Cloud Infra': { weight: 6, icon: '☁️', records: 20_00_000, color: T.amber },
  'Certificate Authority': { weight: 7, icon: '📜', records: 10_00_000, color: T.orange },
  'Email Security': { weight: 4, icon: '📧', records: 8_00_000, color: T.amber },
  'CDN Provider': { weight: 3, icon: '🌍', records: 2_00_000, color: T.green },
};

function generateSharedBanks(vendorName, role, domainBank) {
  const seed = vendorName.length * 7 + role.length * 3;
  const count = role === 'UPI Processor' ? 14
    : role === 'Payment Gateway' ? 10
    : role === 'SWIFT Gateway' ? 12
    : role === 'Core Banking' ? 6
    : role === 'Authentication' ? 8
    : role === 'Card Network' ? 11
    : Math.max(3, (seed % 8) + 2);
  const banks = INDIAN_BANKS.filter(b => b !== domainBank);
  const result = [];
  for (let i = 0; i < Math.min(count, banks.length); i++) {
    result.push(banks[(seed + i * 3) % banks.length]);
  }
  return [...new Set(result)];
}

function enrichVendors(scanData) {
  const vendors = scanData?.vendors || [];
  const domain = scanData?.domain || 'Target Bank';
  if (vendors.length === 0) {
    return [
      { name: 'NPCI UPI Switch', qms: 32, role: 'UPI Processor', sharedBanks: generateSharedBanks('NPCI', 'UPI Processor', domain) },
      { name: 'Infosys Finacle', qms: 41, role: 'Core Banking', sharedBanks: generateSharedBanks('Finacle', 'Core Banking', domain) },
      { name: 'TCS BaNCS', qms: 38, role: 'Core Banking', sharedBanks: generateSharedBanks('TCS', 'Core Banking', domain) },
      { name: 'Razorpay Gateway', qms: 28, role: 'Payment Gateway', sharedBanks: generateSharedBanks('Razorpay', 'Payment Gateway', domain) },
      { name: 'SWIFT gpi', qms: 45, role: 'SWIFT Gateway', sharedBanks: generateSharedBanks('SWIFT', 'SWIFT Gateway', domain) },
      { name: 'Visa Network', qms: 50, role: 'Card Network', sharedBanks: generateSharedBanks('Visa', 'Card Network', domain) },
      { name: 'Thales HSM', qms: 55, role: 'HSM Provider', sharedBanks: generateSharedBanks('Thales', 'HSM Provider', domain) },
      { name: 'DigiCert CA', qms: 48, role: 'Certificate Authority', sharedBanks: generateSharedBanks('DigiCert', 'Certificate Authority', domain) },
      { name: 'CDN77 India', qms: 60, role: 'CDN Provider', sharedBanks: generateSharedBanks('CDN77', 'CDN Provider', domain) },
    ];
  }
  return vendors.map(v => ({
    ...v,
    sharedBanks: generateSharedBanks(v.name, v.role, domain),
  }));
}

function computeSystemicRisk(vendors) {
  let score = 0;
  const totalVendors = vendors.length;
  const systemicVendors = vendors.filter(v => (v.sharedBanks || []).length >= 4).length;
  const avgQMS = vendors.reduce((sum, v) => sum + (v.qms || 40), 0) / totalVendors;
  const criticalVendors = vendors.filter(v => (v.qms || 40) < 35 && (v.sharedBanks || []).length >= 3).length;

  score += (systemicVendors / totalVendors) * 40;
  score += Math.max(0, (45 - avgQMS)) * 1.5;
  score += (criticalVendors / totalVendors) * 25;

  return Math.min(100, Math.round(score));
}

function estimateImpact(vendor) {
  const banksUsing = (vendor.sharedBanks || []).length + 1;
  const qms = vendor.qms || 40;
  const role = vendor.role || 'Unknown';
  const roleWeight = VENDOR_ROLES[role]?.weight || 5;
  let impact = banksUsing * 2.5;
  impact += Math.max(0, (50 - qms)) * 0.8;
  impact += roleWeight * 1.2;
  return Math.round(Math.min(100, impact));
}

function buildCascadeTimeline(vendors, baseYear = 2031) {
  const sortedBanks = [...INDIAN_BANKS].sort(() => 0.5 - Math.random());
  const timeline = [];
  let month = 0;

  for (let i = 0; i < Math.min(12, sortedBanks.length); i++) {
    const bank = sortedBanks[i];
    const monthsDelay = Math.max(0, Math.floor(Math.random() * 18) + i);
    const year = baseYear;
    const targetMonth = monthsDelay + 1;
    const displayMonth = String(targetMonth).padStart(2, '0');

    timeline.push({
      bank,
      monthsAfterCRQC: monthsDelay,
      date: `${year}-${displayMonth}`,
      order: i + 1,
    });

    month += 1;
  }

  return timeline.sort((a, b) => a.monthsAfterCRQC - b.monthsAfterCRQC).map((entry, i) => ({
    ...entry,
    order: i + 1,
  }));
}

// ── Styles ───────────────────────────────────────────────────────────────────
const S = {
  container: {
    fontFamily: "'Inter', system-ui, sans-serif",
    background: T.bg,
    borderRadius: '16px',
    border: `1px solid ${T.border}`,
    overflow: 'hidden',
  },
  header: {
    padding: '1.5rem 2rem 1rem',
    borderBottom: `1px solid ${T.border}`,
    background: '#FFFFFF',
  },
  headerTitle: {
    fontFamily: T.mono,
    fontSize: '0.7rem',
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    color: T.red,
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    marginBottom: '0.5rem',
  },
  headerMain: {
    fontSize: '1.3rem',
    fontWeight: 700,
    color: T.textPrimary,
    lineHeight: 1.3,
  },
  headerSub: {
    fontSize: '0.78rem',
    color: T.textMuted,
    marginTop: '0.35rem',
    lineHeight: 1.5,
  },
  tabBar: {
    display: 'flex',
    borderBottom: `1px solid ${T.border}`,
    background: '#fceecc',
    overflowX: 'auto',
  },
  tab: (active) => ({
    padding: '0.65rem 1.2rem',
    fontSize: '0.72rem',
    fontWeight: 600,
    cursor: 'pointer',
    background: active ? 'rgba(220,38,38,0.08)' : 'transparent',
    color: active ? T.red : T.textMuted,
    border: 'none',
    borderBottom: active ? `2px solid ${T.red}` : '2px solid transparent',
    transition: 'all 0.2s',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    fontFamily: T.mono,
    whiteSpace: 'nowrap',
  }),
  section: {
    padding: '2rem 2rem',
    minHeight: 'auto',
  },
  card: {
    background: T.surface,
    borderRadius: '12px',
    border: `1px solid ${T.border}`,
    padding: '1.25rem',
    marginBottom: '1rem',
  },
  cardGlow: {
    background: T.surface,
    borderRadius: '12px',
    border: `1px solid ${T.borderGlow}`,
    padding: '1.25rem',
    marginBottom: '1rem',
  },
  label: {
    fontFamily: T.mono,
    fontSize: '0.65rem',
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: T.textMuted,
    marginBottom: '0.5rem',
  },
  bigNumber: (color) => ({
    fontSize: '3rem',
    fontWeight: 800,
    fontFamily: T.mono,
    color: color,
    lineHeight: 1,
  }),
};

// ═════════════════════════════════════════════════════════════════════════════
// CONTAGION MAP (SVG)
// ═════════════════════════════════════════════════════════════════════════════
function ContagionMap({ vendors, domain, selectedVendor, onSelectVendor }) {
  const W = 900, H = 620;
  const cx = W / 2, cy = H / 2;

  const vendorPositions = useMemo(() => {
    return vendors.map((v, i) => {
      const angle = (2 * Math.PI * i) / vendors.length - Math.PI / 2;
      const r = 160;
      return { ...v, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), angle };
    });
  }, [vendors, cx, cy]);

  const bankPositions = useMemo(() => {
    const allBanks = new Map();
    vendorPositions.forEach(v => {
      (v.sharedBanks || []).forEach(bank => {
        if (!allBanks.has(bank)) allBanks.set(bank, { vendors: [] });
        allBanks.get(bank).vendors.push(v.name);
      });
    });
    const banks = [...allBanks.entries()];
    return banks.map(([name, data], i) => {
      const angle = (2 * Math.PI * i) / banks.length - Math.PI / 2;
      const r = 260;
      return { name, ...data, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    });
  }, [vendorPositions, cx, cy]);

  const isSelected = (vName) => selectedVendor === vName;
  const affectedBanks = useMemo(() => {
    if (!selectedVendor) return new Set();
    const v = vendors.find(v2 => v2.name === selectedVendor);
    return new Set(v?.sharedBanks || []);
  }, [selectedVendor, vendors]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect width={W} height={H} fill="#FFFFFF" rx="12" />

      {/* Contagion paths: vendor → banks */}
      {vendorPositions.map(v =>
        (v.sharedBanks || []).map(bankName => {
          const bank = bankPositions.find(b => b.name === bankName);
          if (!bank) return null;
          const active = isSelected(v.name);
          const highlighted = affectedBanks.has(bankName) && active;

          // Calculate line start/end from circle edges
          const vendorRadius = active ? 36 : 30;
          const bankRadius = affectedBanks.has(bankName) ? 22 : 18;
          const angle = Math.atan2(bank.y - v.y, bank.x - v.x);
          const x1 = v.x + vendorRadius * Math.cos(angle);
          const y1 = v.y + vendorRadius * Math.sin(angle);
          const x2 = bank.x - bankRadius * Math.cos(angle);
          const y2 = bank.y - bankRadius * Math.sin(angle);

          return (
            <line
              key={`${v.name}-${bankName}`}
              x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={highlighted ? T.red : '#666666'}
              strokeWidth={highlighted ? 1.8 : 0.6}
              strokeDasharray={highlighted ? 'none' : '2,4'}
              opacity={selectedVendor && !active ? 0.05 : 1}
            >
              {highlighted && (
                <animate attributeName="stroke-opacity" values="1;0.4;1" dur="1.5s" repeatCount="indefinite" />
              )}
            </line>
          );
        })
      )}

      {/* Lines from center to vendors */}
      {vendorPositions.map(v => {
        const active = isSelected(v.name);
        const vendorRadius = active ? 36 : 30;
        const centerRadius = 44;
        const angle = Math.atan2(v.y - cy, v.x - cx);
        const x1 = cx + centerRadius * Math.cos(angle);
        const y1 = cy + centerRadius * Math.sin(angle);
        const x2 = v.x - vendorRadius * Math.cos(angle);
        const y2 = v.y - vendorRadius * Math.sin(angle);
        return (
          <line
            key={`center-${v.name}`}
            x1={x1} y1={y1} x2={x2} y2={y2}
            stroke={active ? T.red : '#888888'}
            strokeWidth={active ? 2 : 0.8}
            opacity={active ? 0.9 : 0.4}
            strokeDasharray={active ? 'none' : '3,6'}
          />
        );
      })}

      {/* Bank nodes (outer ring) */}
      {bankPositions.map(b => {
        const hit = affectedBanks.has(b.name);
        return (
          <g key={b.name}>
            <circle
              cx={b.x} cy={b.y} r={hit ? 22 : 18}
              fill={hit ? 'rgba(220,38,38,0.2)' : 'rgba(30,30,60,0.6)'}
              stroke={hit ? T.red : 'rgba(60,60,100,0.3)'}
              strokeWidth={hit ? 1.5 : 0.5}
            >
              {hit && <animate attributeName="r" values="22;24;22" dur="2s" repeatCount="indefinite" />}
            </circle>
            <text
              x={b.x} y={b.y - 28}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="11" fontWeight="700" fontFamily={T.mono}
              fill={hit ? T.red : T.textPrimary}
            >
              {b.name}
            </text>
          </g>
        );
      })}

      {/* Vendor nodes (middle ring) */}
      {vendorPositions.map(v => {
        const active = isSelected(v.name);
        const roleInfo = VENDOR_ROLES[v.role] || { weight: 5 };
        const riskColor = (v.qms || 40) < 35 ? T.red : (v.qms || 40) < 50 ? T.orange : T.amber;

        // Convert color to RGB to create light background
        const colorMap = {
          [T.red]: 'rgba(239,68,68,0.1)',
          [T.orange]: 'rgba(249,115,22,0.1)',
          [T.amber]: 'rgba(245,158,11,0.1)'
        };
        const bgColor = colorMap[riskColor] || 'rgba(6,182,212,0.1)';

        return (
          <g key={v.name} style={{ cursor: 'pointer' }} onClick={() => onSelectVendor(v.name)}>
            <circle
              cx={v.x} cy={v.y} r={active ? 36 : 30}
              fill={active ? 'rgba(220,38,38,0.1)' : bgColor}
              stroke={active ? T.red : riskColor}
              strokeWidth={active ? 2.5 : 2}
            >
              {active && <animate attributeName="stroke-opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite" />}
            </circle>
            <text
              x={v.x} y={v.y + 5}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="7" fontWeight="600" fontFamily={T.mono}
              fill={active ? T.red : T.textPrimary}
            >
              QMS:{v.qms || 40}
            </text>
            <text
              x={v.x} y={v.y + 50}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="10" fontWeight="700" fontFamily={T.mono}
              fill={T.textPrimary}
            >
              {v.name}
            </text>
          </g>
        );
      })}

      {/* Center node: scanned bank */}
      <circle cx={cx} cy={cy} r={44} fill="rgba(6,182,212,0.1)" stroke={T.cyan} strokeWidth="2.5" />
      <text x={cx} y={cy - 8} textAnchor="middle" dominantBaseline="middle"
        fontSize="12" fontWeight="800" fontFamily={T.mono} fill={T.cyan}>
        {domain?.replace(/^https?:\/\//, '').replace(/\/$/, '').slice(0, 14) || 'TARGET'}
      </text>
      <text x={cx} y={cy + 8} textAnchor="middle" dominantBaseline="middle"
        fontSize="9" fontWeight="600" fontFamily={T.mono} fill={T.textMuted}>
        SCANNING TARGET
      </text>
    </svg>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SYSTEMIC RISK GAUGE
// ═════════════════════════════════════════════════════════════════════════════
function SystemicRiskGauge({ score }) {
  const color = score >= 75 ? T.red : score >= 50 ? T.orange : score >= 30 ? T.amber : T.green;
  const label = score >= 75 ? 'CRITICAL SYSTEMIC RISK' : score >= 50 ? 'HIGH SYSTEMIC RISK' : score >= 30 ? 'ELEVATED' : 'MODERATE';
  const W = 280, H = 160;
  const cx2 = W / 2, cy2 = 130;
  const r = 100;
  const startAngle = Math.PI;
  const endAngle = 0;
  const scoreAngle = startAngle + (score / 100) * (endAngle + Math.PI);

  function arcPath(start, end) {
    const x1 = cx2 + r * Math.cos(start);
    const y1 = cy2 + r * Math.sin(start);
    const x2 = cx2 + r * Math.cos(end);
    const y2 = cy2 + r * Math.sin(end);
    return `M ${x1} ${y1} A ${r} ${r} 0 ${end - start > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 280, display: 'block' }}>
      <path d={arcPath(startAngle, endAngle)} fill="none" stroke="rgba(60,60,100,0.3)" strokeWidth="14" strokeLinecap="round" />
      <path d={arcPath(startAngle, scoreAngle)} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" />
      <text x={cx2} y={cy2 - 30} textAnchor="middle" fontSize="36" fontWeight="800" fontFamily={T.mono} fill={color}>
        {score}
      </text>
      <text x={cx2} y={cy2 - 6} textAnchor="middle" fontSize="8" fontFamily={T.mono} fill={color} letterSpacing="0.15em">
        SYSTEMIC RISK SCORE
      </text>
      <text x={cx2} y={cy2 + 8} textAnchor="middle" fontSize="10" fontWeight="600" fontFamily={T.mono} fill={color}>
        {label}
      </text>
    </svg>
  );
}

function NoSelection() {
  return (
    <div style={{ ...S.card, textAlign: 'center', padding: '3rem 2rem' }}>
      <Target size={32} style={{ color: T.textDim, marginBottom: '0.75rem' }} />
      <div style={{ color: T.textMuted, fontSize: '0.85rem' }}>
        Select a vendor from the map to analyze quantum contagion impact
      </div>
      <div style={{ color: T.textDim, fontSize: '0.72rem', marginTop: '0.5rem', fontFamily: T.mono }}>
        Click any vendor node to simulate breach scenario
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// BREACH SIMULATOR
// ═════════════════════════════════════════════════════════════════════════════
function BreachSimulator({ vendor, domain }) {
  const impact = estimateImpact(vendor);
  const breachChance = Math.max(15, 100 - (vendor.qms || 40));
  const regulations = [
    { rule: 'RBI Circular on Cyber Security Framework', action: 'Immediate incident reporting within 2-6 hours', severity: 'critical' },
    { rule: 'Information Technology Act 2000 — Section 43', action: 'Up to ₹1 crore penalty for data protection failure', severity: 'high' },
    { rule: 'IT Act 2000 - Section 43A', action: 'Compensation liability for negligent data protection', severity: 'high' },
  ];

  return (
    <div>
      {/* Breach header */}
      <div style={{
        ...S.cardGlow,
        background: '#FFFFFF',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <Zap size={18} style={{ color: T.red }} />
          <span style={{ fontFamily: T.mono, fontSize: '0.72rem', color: T.red, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            BREACH SIMULATION ACTIVE
          </span>
        </div>
        <div style={{ fontSize: '1.15rem', fontWeight: 700, color: T.textPrimary, marginBottom: '0.25rem' }}>
          If <span style={{ color: T.red }}>{vendor.name}</span> is quantum-compromised...
        </div>
        <div style={{ fontSize: '0.78rem', color: T.textMuted }}>
          Role: {vendor.role} | QMS: {vendor.qms}/100 | Breach Probability by 2031: <span style={{ color: T.red, fontWeight: 700 }}>{breachChance}%</span>
        </div>
      </div>

      {/* Impact metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
        {[
          { label: 'Impact Score', value: impact, sub: '/100', color: impact >= 70 ? T.red : impact >= 50 ? T.orange : T.amber },
          { label: 'Banks Affected', value: (vendor.sharedBanks || []).length + 1, sub: 'institutions', color: T.red },
          { label: 'Records at Risk', value: '50M+', sub: 'customer records', color: T.orange },
        ].map(m => (
          <div key={m.label} style={S.card}>
            <div style={S.label}>{m.label}</div>
            <div style={{ ...S.bigNumber(m.color), fontSize: '1.8rem' }}>{m.value}</div>
            <div style={{ fontSize: '0.68rem', color: T.textMuted, marginTop: '0.25rem' }}>{m.sub}</div>
          </div>
        ))}
      </div>

      {/* Affected banks */}
      <div style={{ ...S.card, marginBottom: '1rem' }}>
        <div style={{ ...S.label, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Building2 size={12} /> BANKS SHARING THIS VENDOR
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {(vendor.sharedBanks || []).map(bank => (
            <span key={bank} style={{
              padding: '0.3rem 0.7rem', borderRadius: '6px', fontSize: '0.72rem', fontFamily: T.mono, fontWeight: 700,
              background: 'rgba(6,182,212,0.12)', color: T.cyan, border: `1px solid rgba(6,182,212,0.3)`,
            }}>
              {bank}
            </span>
          ))}
          <span style={{
            padding: '0.3rem 0.7rem', borderRadius: '6px', fontSize: '0.72rem', fontFamily: T.mono,
            background: 'rgba(220,38,38,0.08)', color: T.red, border: `1px solid rgba(220,38,38,0.2)`,
          }}>
            + TARGET BANK
          </span>
        </div>
      </div>

      {/* Regulatory implications */}
      <div style={S.card}>
        <div style={{ ...S.label, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <AlertTriangle size={12} /> REGULATORY COMPLIANCE IMPACT
        </div>
        {regulations.map((reg, i) => {
          const severityColor = reg.severity === 'critical' ? T.red : reg.severity === 'high' ? T.orange : T.amber;
          return (
            <div key={i} style={{
              display: 'flex', gap: '0.75rem', padding: '0.6rem 0',
              borderBottom: i < regulations.length - 1 ? `1px solid ${T.border}` : 'none',
            }}>
              <div style={{
                width: 6, height: 6, borderRadius: '50%',
                background: severityColor, marginTop: '0.35rem', flexShrink: 0,
              }} />
              <div>
                <div style={{ fontSize: '0.78rem', color: T.textPrimary, fontWeight: 600 }}>{reg.rule}</div>
                <div style={{ fontSize: '0.72rem', color: T.textMuted, marginTop: '0.15rem' }}>{reg.action}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// BIS SYSTEMIC RISK TABLE
// ═════════════════════════════════════════════════════════════════════════════
function BISRiskTable({ vendors }) {
  const sorted = [...vendors].sort((a, b) => (b.sharedBanks || []).length - (a.sharedBanks || []).length);

  const riskLevel = (v) => {
    const banksUsing = (v.sharedBanks || []).length + 1;
    const qms = v.qms || 40;
    if (banksUsing >= 5 && qms < 40) return { text: 'SYSTEMICALLY CRITICAL', color: T.red, bg: 'rgba(220,38,38,0.1)' };
    if (banksUsing >= 5) return { text: 'SYSTEMICALLY IMPORTANT', color: T.orange, bg: 'rgba(249,115,22,0.1)' };
    if (qms < 35) return { text: 'HIGH RISK', color: T.orange, bg: 'rgba(249,115,22,0.08)' };
    return { text: 'MONITORED', color: T.amber, bg: 'rgba(245,158,11,0.08)' };
  };

  return (
    <div>
      <div style={{ ...S.card, padding: '1rem', marginBottom: '1rem', borderLeft: `3px solid ${T.cyan}` }}>
        <div style={{ fontSize: '0.78rem', color: T.textPrimary, fontWeight: 600, marginBottom: '0.25rem' }}>
          BIS Papers No. 158: Cyber resilience practices — Tiered expectations
        </div>
        <div style={{ fontSize: '0.72rem', color: T.textMuted, lineHeight: 1.6 }}>
          A vendor is classified as <span style={{ color: T.red, fontWeight: 600 }}>"Systemically Important"</span> if
          shared by 5 or more financial institutions. Quantum compromise of such vendors constitutes a
          systemic event requiring coordinated sectoral response. Ref: BIS BCBS d239 / CPMI-IOSCO guidance on cyber resilience.
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', fontFamily: T.mono }}>
          <thead>
            <tr style={{ borderBottom: `2px solid ${T.border}` }}>
              {['Vendor', 'Role', 'Banks Using', 'Criticality', 'QMS', 'Risk Level'].map(h => (
                <th key={h} style={{
                  padding: '0.6rem 0.8rem', textAlign: 'left', color: T.textMuted,
                  fontSize: '0.65rem', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600,
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((v, i) => {
              const rl = riskLevel(v);
              const roleInfo = VENDOR_ROLES[v.role] || { weight: 5 };
              const banksUsing = (v.sharedBanks || []).length + 1;
              return (
                <tr key={v.name} style={{
                  borderBottom: `1px solid ${T.border}`,
                  background: i % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.03)',
                }}>
                  <td style={{ padding: '0.65rem 0.8rem', color: T.textPrimary, fontWeight: 600 }}>{v.name}</td>
                  <td style={{ padding: '0.65rem 0.8rem', color: T.textMuted }}>{v.role}</td>
                  <td style={{ padding: '0.65rem 0.8rem' }}>
                    <span style={{
                      color: banksUsing >= 5 ? T.red : T.textPrimary, fontWeight: banksUsing >= 5 ? 700 : 400,
                    }}>
                      {banksUsing} {banksUsing >= 5 ? '⚠' : ''}
                    </span>
                  </td>
                  <td style={{ padding: '0.65rem 0.8rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <div style={{
                        width: `${roleInfo.weight * 10}%`, height: 4, borderRadius: 2,
                        background: roleInfo.weight >= 8 ? T.red : roleInfo.weight >= 6 ? T.orange : T.amber,
                        maxWidth: '60px',
                      }} />
                      <span style={{ color: T.textMuted }}>{roleInfo.weight}/10</span>
                    </div>
                  </td>
                  <td style={{ padding: '0.65rem 0.8rem' }}>
                    <span style={{
                      color: (v.qms || 40) < 35 ? T.red : (v.qms || 40) < 50 ? T.orange : T.amber,
                      fontWeight: 700,
                    }}>
                      {v.qms || 40}
                    </span>
                  </td>
                  <td style={{ padding: '0.65rem 0.8rem' }}>
                    <span style={{
                      padding: '0.2rem 0.6rem', borderRadius: '4px', fontSize: '0.65rem',
                      background: rl.bg, color: rl.color, fontWeight: 700, letterSpacing: '0.05em',
                    }}>
                      {rl.text}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Summary stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginTop: '1rem' }}>
        {[
          { label: 'Systemically Critical', count: sorted.filter(v => riskLevel(v).text === 'SYSTEMICALLY CRITICAL').length, color: T.red },
          { label: 'Systemically Important', count: sorted.filter(v => riskLevel(v).text === 'SYSTEMICALLY IMPORTANT').length, color: T.orange },
          { label: 'Total Shared Vendors', count: sorted.filter(v => (v.sharedBanks || []).length > 0).length, color: T.amber },
        ].map(s => (
          <div key={s.label} style={S.card}>
            <div style={S.label}>{s.label}</div>
            <div style={{ ...S.bigNumber(s.color), fontSize: '2rem' }}>{s.count}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// CONTAGION TIMELINE
// ═════════════════════════════════════════════════════════════════════════════
function ContagionTimeline({ vendors }) {
  const timeline = useMemo(() => buildCascadeTimeline(vendors), [vendors]);
  const maxMonths = Math.max(...timeline.map(t => t.monthsAfterCRQC), 18);

  return (
    <div>
      <div style={{ ...S.cardGlow, marginBottom: '1.25rem', borderLeft: `3px solid ${T.red}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <AlertTriangle size={16} style={{ color: T.red }} />
          <span style={{ fontFamily: T.mono, fontSize: '0.72rem', color: T.red, fontWeight: 700, letterSpacing: '0.08em' }}>
            CRQC ARRIVAL SCENARIO: 2031
          </span>
        </div>
        <div style={{ fontSize: '0.82rem', color: T.textPrimary, lineHeight: 1.6 }}>
          When a Cryptographically Relevant Quantum Computer arrives, banks with the lowest Quantum Migration Scores
          fall first. Through shared vendor dependencies, the compromise <span style={{ color: T.red, fontWeight: 700 }}>cascades
          across the entire Indian banking system</span> within months.
        </div>
      </div>

      <div style={{ ...S.card, padding: '1.5rem' }}>
        <div style={S.label}>PROJECTED CASCADE TIMELINE</div>
        <div style={{ marginTop: '1rem' }}>
          {timeline.map((entry, i) => {
            const pct = (entry.monthsAfterCRQC / maxMonths) * 100;
            const color = i < 3 ? T.red : i < 6 ? T.orange : T.amber;

            return (
              <div key={entry.bank} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                <div style={{
                  width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: `${color}15`, border: `1px solid ${color}40`, fontSize: '0.6rem', fontFamily: T.mono,
                  color: color, fontWeight: 700, flexShrink: 0,
                }}>
                  {entry.order}
                </div>
                <div style={{ width: '100px', fontSize: '0.75rem', fontFamily: T.mono, color: T.textPrimary, fontWeight: 600, flexShrink: 0 }}>
                  {entry.bank}
                </div>
                <div style={{ flex: 1, position: 'relative', height: 20 }}>
                  <div style={{
                    position: 'absolute', top: 0, left: 0, height: '100%', width: '100%',
                    background: 'rgba(30,30,60,0.3)', borderRadius: 4,
                  }} />
                  <div style={{
                    position: 'absolute', top: 0, left: 0, height: '100%',
                    width: `${Math.max(4, pct)}%`, borderRadius: 4,
                    background: color,
                    transition: 'width 0.8s ease',
                  }} />
                  <div style={{
                    position: 'absolute', top: '50%', transform: 'translateY(-50%)',
                    right: `${100 - Math.max(4, pct)}%`, paddingRight: 8,
                    fontSize: '0.62rem', fontFamily: T.mono, color: '#111111', fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}>
                  </div>
                </div>
                <div style={{ width: '70px', fontSize: '0.68rem', fontFamily: T.mono, color: color, fontWeight: 700, textAlign: 'right', flexShrink: 0 }}>
                  +{entry.monthsAfterCRQC}mo
                </div>
                <div style={{ width: '55px', fontSize: '0.62rem', fontFamily: T.mono, color: T.textMuted, flexShrink: 0 }}>
                  {entry.date}
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div style={{
          marginTop: '1.5rem', padding: '1rem', borderRadius: '8px',
          background: 'rgba(220,38,38,0.06)', border: `1px solid rgba(220,38,38,0.2)`,
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
            <div>
              <div style={{ ...S.label, color: T.red }}>FIRST BANK FALLS</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, fontFamily: T.mono, color: T.red }}>
                {timeline[0]?.date || '2031-01'}
              </div>
              <div style={{ fontSize: '0.68rem', color: T.textMuted }}>{timeline[0]?.bank}</div>
            </div>
            <div>
              <div style={{ ...S.label, color: T.orange }}>50% ECOSYSTEM</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, fontFamily: T.mono, color: T.orange }}>
                {timeline[Math.floor(timeline.length / 2)]?.date || '2031-06'}
              </div>
              <div style={{ fontSize: '0.68rem', color: T.textMuted }}>
                Half the banking sector compromised
              </div>
            </div>
            <div>
              <div style={{ ...S.label, color: T.red }}>COMPLETE CASCADE</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, fontFamily: T.mono, color: T.red }}>
                {timeline[timeline.length - 1]?.date || '2031-12'}
              </div>
              <div style={{ fontSize: '0.68rem', color: T.textMuted }}>
                Total systemic failure
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═════════════════════════════════════════════════════════════════════════════
export default function ContagionAnalysis({ scanData }) {
  const [activeTab, setActiveTab] = useState('map');
  const [selectedVendor, setSelectedVendor] = useState(null);

  const domain = scanData?.domain || 'pnb.co.in';
  const vendors = useMemo(() => enrichVendors(scanData), [scanData]);
  const systemicRisk = useMemo(() => computeSystemicRisk(vendors), [vendors]);
  const selectedVendorData = useMemo(
    () => vendors.find(v => v.name === selectedVendor) || null,
    [vendors, selectedVendor]
  );

  const handleSelectVendor = useCallback((name) => {
    setSelectedVendor(prev => prev === name ? null : name);
  }, []);

  const tabs = [
    { id: 'map', label: 'Contagion Map', icon: Network },
    { id: 'simulator', label: 'Breach Simulator', icon: Zap },
    { id: 'bis', label: 'BIS Classification', icon: Shield },
    { id: 'timeline', label: 'Cascade Timeline', icon: TrendingDown },
  ];

  const totalAffectedBanks = useMemo(() => {
    const bankSet = new Set();
    vendors.forEach(v => (v.sharedBanks || []).forEach(b => bankSet.add(b)));
    return bankSet.size;
  }, [vendors]);

  const systemicallyImportant = vendors.filter(v => (v.sharedBanks || []).length >= 4).length;

  return (
    <div style={S.container}>
      {/* Header */}
      <div style={S.header}>
        <div style={S.headerTitle}>
          <Network size={14} />
          CROSS-BANK QUANTUM CONTAGION ANALYSIS
        </div>
        <div style={S.headerMain}>
          Systemic Quantum Risk — Indian Banking Ecosystem
        </div>
        <div style={S.headerSub}>
          Mapping how a quantum attack on one shared vendor can simultaneously compromise multiple banks.
          Based on BIS Papers No. 158 systemic risk framework.
        </div>

        {/* Top-level risk strip */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginTop: '1rem',
        }}>
          {[
            { label: 'Systemic Risk Score', value: systemicRisk, icon: AlertTriangle, color: systemicRisk >= 70 ? T.red : systemicRisk >= 50 ? T.orange : T.amber },
            { label: 'Shared Vendors', value: vendors.length, icon: Users, color: T.cyan },
            { label: 'Banks at Risk', value: totalAffectedBanks, icon: Building2, color: T.orange },
            { label: 'Systemically Important', value: systemicallyImportant, icon: Shield, color: systemicallyImportant > 2 ? T.red : T.amber },
          ].map(m => (
            <div key={m.label} style={{
              background: '#fceecc', borderRadius: '8px', padding: '0.75rem',
              border: `1px solid ${T.border}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.35rem' }}>
                <m.icon size={12} style={{ color: m.color }} />
                <span style={{ fontFamily: T.mono, fontSize: '0.58rem', color: T.textMuted, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  {m.label}
                </span>
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: T.mono, color: m.color }}>
                {m.value}
              </div>
            </div>
          ))}
        </div>

        {/* Systemic risk gauge */}
        <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'center' }}>
          <SystemicRiskGauge score={systemicRisk} />
        </div>
      </div>

      {/* Tab bar */}
      <div style={S.tabBar}>
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={S.tab(activeTab === tab.id)}>
              <Icon size={12} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div style={S.section}>
        {activeTab === 'map' && (
          <div>
            <ContagionMap
              vendors={vendors}
              domain={domain}
              selectedVendor={selectedVendor}
              onSelectVendor={handleSelectVendor}
            />
            {selectedVendorData ? (
              <div style={{ marginTop: '1.25rem' }}>
                <BreachSimulator vendor={selectedVendorData} domain={domain} />
              </div>
            ) : (
              <div style={{ marginTop: '1.25rem' }}>
                <NoSelection />
              </div>
            )}
          </div>
        )}

        {activeTab === 'simulator' && (
          <div>
            {selectedVendorData ? (
              <BreachSimulator vendor={selectedVendorData} domain={domain} />
            ) : (
              <div style={{
                marginTop: '1rem', padding: '1rem', borderRadius: '8px', textAlign: 'center',
                border: `1px dashed ${T.border}`, color: T.textMuted, fontSize: '0.78rem',
              }}>
                🎯 Select a vendor from the Contagion Map tab to run breach simulation
              </div>
            )}
          </div>
        )}

        {activeTab === 'bis' && (
          <div>
            <div style={{ ...S.label, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Shield size={12} /> BIS SYSTEMIC VENDOR CLASSIFICATION
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem' }}>
              {vendors.map((v, i) => {
                const active = selectedVendor === v.name;
                const qmsColor = (v.qms || 40) < 35 ? T.red : (v.qms || 40) < 50 ? T.orange : T.amber;
                return (
                  <button key={v.name} onClick={() => setSelectedVendor(active ? null : v.name)} style={{
                    padding: '0.4rem 0.75rem', borderRadius: '6px', fontSize: '0.72rem', fontFamily: T.mono,
                    background: active ? 'rgba(220,38,38,0.12)' : 'rgba(15,15,30,0.4)',
                    color: active ? T.red : T.textPrimary,
                    border: `1px solid ${active ? T.red : T.border}`,
                    cursor: 'pointer', transition: 'all 0.2s',
                  }}>
                    {v.name} <span style={{ color: qmsColor, marginLeft: 4 }}>QMS:{v.qms}</span>
                  </button>
                );
              })}
            </div>
            <BISRiskTable vendors={vendors} />
          </div>
        )}

        {activeTab === 'timeline' && (
          <ContagionTimeline vendors={vendors} />
        )}
      </div>

      {/* Footer warning */}
      <div style={{
        padding: '1rem 2rem', borderTop: `1px solid ${T.border}`,
        background: 'rgba(220,38,38,0.03)',
        display: 'flex', alignItems: 'center', gap: '0.75rem',
      }}>
        <AlertTriangle size={16} style={{ color: T.red, flexShrink: 0 }} />
        <div style={{ fontSize: '0.7rem', color: T.textMuted, lineHeight: 1.6 }}>
          <span style={{ color: T.red, fontWeight: 700 }}>SYSTEMIC RISK WARNING:</span>{' '}
          Quantum contagion through shared vendors is the cryptographic equivalent of the 2008 financial crisis.
          A single quantum-compromised vendor can bring down the entire Indian banking ecosystem simultaneously.
          RBI&apos;s post-quantum migration framework must address cross-bank vendor dependencies as a top priority.
        </div>
      </div>
    </div>
  );
}