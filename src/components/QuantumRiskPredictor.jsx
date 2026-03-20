import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { Brain, TrendingUp, AlertTriangle, Shield, Zap, Clock, Target, ChevronDown, ChevronRight, Sliders } from 'lucide-react';

// ── Theme constants ──────────────────────────────────────────────────────────
const T = {
  bgMain: '#FFFFFF',
  bgSurface: '#FCEECC',
  cyan: '#0891b2',
  cyanGlow: 'rgba(8,145,178,0.25)',
  textPrimary: '#111111',
  textMuted: '#666666',
  ready: '#22c55e',
  warning: '#f59e0b',
  critical: '#dc2626',
  mono: "'JetBrains Mono', monospace",
};

// ── GRI CRQC probability curve (cumulative) ─────────────────────────────────
const GRI_CURVE = [
  { year: 2025, low: 0.01, mid: 0.02, high: 0.03 },
  { year: 2026, low: 0.02, mid: 0.03, high: 0.05 },
  { year: 2027, low: 0.03, mid: 0.05, high: 0.08 },
  { year: 2028, low: 0.05, mid: 0.075, high: 0.10 },
  { year: 2029, low: 0.08, mid: 0.12, high: 0.17 },
  { year: 2030, low: 0.15, mid: 0.20, high: 0.25 },
  { year: 2031, low: 0.19, mid: 0.265, high: 0.34 },
  { year: 2032, low: 0.24, mid: 0.34, high: 0.44 },
  { year: 2033, low: 0.30, mid: 0.42, high: 0.52 },
  { year: 2034, low: 0.35, mid: 0.50, high: 0.58 },
  { year: 2035, low: 0.40, mid: 0.50, high: 0.60 },
  { year: 2036, low: 0.48, mid: 0.58, high: 0.68 },
  { year: 2037, low: 0.55, mid: 0.65, high: 0.75 },
  { year: 2038, low: 0.62, mid: 0.72, high: 0.82 },
  { year: 2039, low: 0.68, mid: 0.78, high: 0.88 },
  { year: 2040, low: 0.75, mid: 0.85, high: 0.92 },
];

// ── Feature extraction ──────────────────────────────────────────────────────
function extractFeatures(scanData) {
  const tls = scanData?.tlsVersions || {};
  const keys = scanData?.keyAlgorithms || {};
  const deprecated = scanData?.deprecatedFeatures || [];
  const hndl = scanData?.hndlStatus || 'UNKNOWN';
  const eco = scanData?.ecosystemQms || {};

  const tls13Pct = tls.tls13 || 0;
  const rsa2048Pct = keys.rsa2048 || 0;
  const ecdsaPct = keys.ecdsa || keys.ecdsaP256 || keys.ecdsaP384 || 0;
  const ed25519Pct = keys.ed25519 || 0;
  const deprecatedCount = deprecated.length;

  // Estimate average key size from algorithm mix
  const rsaBits = (keys.rsa2048 || 0) * 2048 + (keys.rsa3072 || 0) * 3072 + (keys.rsa4096 || 0) * 4096;
  const ecBits = (ecdsaPct) * 256 + (ed25519Pct) * 255;
  const totalPct = (keys.rsa2048 || 0) + (keys.rsa3072 || 0) + (keys.rsa4096 || 0) + ecdsaPct + ed25519Pct;
  const avgKeySize = totalPct > 0 ? (rsaBits + ecBits) / totalPct : 2048;

  const protocolDiversity = [tls.tls10, tls.tls11, tls.tls12, tls.tls13].filter(v => v && v > 0).length;
  const hndlBinary = (hndl === 'OPEN' || hndl === 'CRITICAL') ? 1 : 0;
  const vendorCount = eco.vendors ? eco.vendors.length : (scanData?.vendors || []).length || 0;

  return {
    tls13Pct,
    rsa2048Pct,
    ecdsaPct,
    ed25519Pct,
    deprecatedCount,
    avgKeySize,
    protocolDiversity,
    hndlBinary,
    vendorCount,
  };
}

// ── Risk scoring model ──────────────────────────────────────────────────────
function computeRiskModel(features, overrides = {}) {
  const f = { ...features, ...overrides };

  // --- Risk Score (0-100, higher = worse) ---
  const weights = {
    tls13: -0.25,       // more TLS 1.3 = less risk
    rsa2048: 0.30,      // more RSA-2048 = more risk
    ecdsa: 0.05,        // moderate risk (not PQC)
    ed25519: -0.10,     // crypto agility signal
    deprecated: 8.0,    // each deprecated feature adds risk
    protocolDiv: 6.0,   // supporting old protocols = risk
    hndl: 15.0,         // HNDL exposure is severe
    vendorRisk: 2.0,    // each vendor adds migration complexity
  };

  let rawScore = 30; // baseline
  rawScore += weights.tls13 * f.tls13Pct;
  rawScore += weights.rsa2048 * f.rsa2048Pct;
  rawScore += weights.ecdsa * f.ecdsaPct;
  rawScore += weights.ed25519 * f.ed25519Pct;
  rawScore += weights.deprecated * f.deprecatedCount;
  rawScore += weights.protocolDiv * Math.max(0, f.protocolDiversity - 1);
  rawScore += weights.hndl * f.hndlBinary;
  rawScore += weights.vendorRisk * f.vendorCount;

  const riskScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  // --- Migration time estimate (years) ---
  const baseMigrationYears = 3;
  const migrationFactors =
    (f.rsa2048Pct / 100) * 2.5 +
    (f.deprecatedCount * 0.4) +
    (f.vendorCount * 0.3) +
    ((100 - f.tls13Pct) / 100) * 1.5 +
    (f.hndlBinary * 0.5);
  const migrationYears = Math.max(2, Math.min(10, baseMigrationYears + migrationFactors));

  // --- Years Until Vulnerable ---
  // Find the year where mid probability crosses 50%
  const crqcShift = overrides.crqcShift || 0;
  let crqcMidYear = 2034;
  for (const pt of GRI_CURVE) {
    if (pt.mid >= 0.50) { crqcMidYear = pt.year; break; }
  }
  crqcMidYear += crqcShift;

  const currentYear = 2026;
  const migrationCompleteYear = currentYear + migrationYears;
  const yearsUntilVulnerable = Math.max(2, Math.min(15, crqcMidYear - currentYear));
  const safetyMargin = crqcMidYear - migrationCompleteYear;

  // --- Breakdown factors ---
  const factors = [
    { name: 'TLS 1.3 Coverage', value: f.tls13Pct, unit: '%', impact: f.tls13Pct >= 80 ? 'positive' : f.tls13Pct >= 50 ? 'neutral' : 'negative', weight: 25 },
    { name: 'RSA-2048 Exposure', value: f.rsa2048Pct, unit: '%', impact: f.rsa2048Pct <= 20 ? 'positive' : f.rsa2048Pct <= 50 ? 'neutral' : 'negative', weight: 30 },
    { name: 'Deprecated Features', value: f.deprecatedCount, unit: '', impact: f.deprecatedCount === 0 ? 'positive' : f.deprecatedCount <= 2 ? 'neutral' : 'negative', weight: 15 },
    { name: 'HNDL Exposure', value: f.hndlBinary ? 'Active' : 'None', unit: '', impact: f.hndlBinary ? 'negative' : 'positive', weight: 15 },
    { name: 'Crypto Agility', value: f.ed25519Pct, unit: '%', impact: f.ed25519Pct >= 10 ? 'positive' : 'neutral', weight: 10 },
    { name: 'Vendor Complexity', value: f.vendorCount, unit: ' vendors', impact: f.vendorCount <= 3 ? 'positive' : f.vendorCount <= 6 ? 'neutral' : 'negative', weight: 5 },
  ];

  // --- Confidence ---
  const dataPoints = [f.tls13Pct > 0, f.rsa2048Pct > 0 || f.ecdsaPct > 0, f.deprecatedCount >= 0, true].filter(Boolean).length;
  const confidence = Math.min(95, 50 + dataPoints * 10 + (f.vendorCount > 0 ? 5 : 0));

  return {
    riskScore,
    migrationYears: Math.round(migrationYears * 10) / 10,
    migrationCompleteYear: Math.round(migrationCompleteYear * 10) / 10,
    crqcMidYear,
    yearsUntilVulnerable,
    safetyMargin: Math.round(safetyMargin * 10) / 10,
    factors,
    confidence,
  };
}

// ── Generate AI insight text ────────────────────────────────────────────────
function generateInsight(domain, bankQms, model) {
  const margin = model.safetyMargin;
  const marginWord = margin >= 2 ? 'positive' : margin >= 0 ? 'narrow positive' : 'negative';
  const urgency = margin < 0 ? 'URGENT' : margin < 2 ? 'HIGH' : 'MODERATE';

  const recommendations = [];
  for (const f of model.factors) {
    if (f.impact === 'negative') {
      if (f.name === 'RSA-2048 Exposure') recommendations.push('Migrate RSA-2048 endpoints to ECDSA P-384 or hybrid ML-KEM as first priority');
      else if (f.name === 'TLS 1.3 Coverage') recommendations.push('Accelerate TLS 1.3 rollout across all production endpoints');
      else if (f.name === 'Deprecated Features') recommendations.push('Eliminate deprecated cryptographic features (3DES, SHA-1, RC4) immediately');
      else if (f.name === 'HNDL Exposure') recommendations.push('Implement hybrid PQC key exchange to mitigate Harvest-Now-Decrypt-Later threat');
      else if (f.name === 'Vendor Complexity') recommendations.push('Consolidate vendor cryptographic dependencies and require PQC roadmaps');
    }
  }
  if (recommendations.length === 0) recommendations.push('Maintain current posture and begin PQC pilot programs');
  const top3 = recommendations.slice(0, 3);

  return `Based on ${domain || 'this domain'}'s current cryptographic posture (QMS ${bankQms || 'N/A'}/100), our model predicts the full post-quantum migration will require approximately ${model.migrationYears} years, with an estimated completion date of ${Math.round(model.migrationCompleteYear)}. With CRQC arrival estimated between 2030\u20132035 at 50% cumulative probability (GRI 2024 report), this creates a ${marginWord} margin of ${Math.abs(model.safetyMargin)} years. Migration urgency: ${urgency}. Priority actions: ${top3.map((r, i) => `(${i + 1}) ${r}`).join('; ')}.`;
}

// ── Reusable tiny components ────────────────────────────────────────────────
const SectionLabel = ({ icon: Icon, text }) => (
  <div style={{
    color: T.textMuted, fontSize: '0.7rem', fontFamily: T.mono,
    letterSpacing: '0.08em', textTransform: 'uppercase',
    display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem',
  }}>
    {Icon && <Icon size={14} style={{ color: T.cyan }} />} {text}
  </div>
);

const Card = ({ children, style }) => (
  <div style={{
    background: T.bgSurface, border: '1px solid rgba(0,0,0,0.15)',
    borderRadius: '12px', padding: '1.25rem', ...style,
  }}>
    {children}
  </div>
);

const SECTION_HEADER_STYLE = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  cursor: 'pointer',
  padding: '0.5rem 0',
  userSelect: 'none',
};

const SectionHeader = ({ sectionKey, icon: Icon, title, badge, expanded, onToggle }) => (
  <div style={SECTION_HEADER_STYLE} onClick={() => onToggle(sectionKey)}>
    {expanded
      ? <ChevronDown size={14} style={{ color: T.cyan }} />
      : <ChevronRight size={14} style={{ color: T.textMuted }} />}
    {Icon && <Icon size={14} style={{ color: T.cyan }} />}
    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: T.textPrimary, letterSpacing: '0.02em' }}>
      {title}
    </span>
    {badge && (
      <span style={{
        fontSize: '0.6rem', fontFamily: T.mono, padding: '0.15rem 0.5rem',
        borderRadius: '4px', background: 'rgba(8,145,178,0.15)', color: T.cyan,
        marginLeft: 'auto',
      }}>
        {badge}
      </span>
    )}
  </div>
);

// ── SVG Timeline Chart ──────────────────────────────────────────────────────
function RiskTimeline({ model, crqcShift }) {
  const containerRef = useRef(null);
  const [width, setWidth] = useState(700);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const e of entries) setWidth(e.contentRect.width);
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const startYear = 2025;
  const endYear = 2040;
  const range = endYear - startYear;
  const h = 180;
  const pad = { left: 45, right: 20, top: 30, bottom: 40 };
  const chartW = width - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;
  const x = (year) => pad.left + ((year - startYear) / range) * chartW;
  const currentYear = 2026;

  const crqcEarlyYear = Math.max(startYear, 2030 + (crqcShift || 0));
  const crqcLateYear = Math.min(endYear, 2035 + (crqcShift || 0));
  const migCompYear = model.migrationCompleteYear;

  const marginColor = model.safetyMargin >= 2 ? T.ready : model.safetyMargin >= 0 ? T.warning : T.critical;
  const marginLabel = model.safetyMargin >= 0
    ? `+${model.safetyMargin}yr margin`
    : `${model.safetyMargin}yr gap`;

  return (
    <div ref={containerRef} style={{ width: '100%' }}>
      <svg width={width} height={h} style={{ display: 'block' }}>
        {/* Grid lines */}
        {Array.from({ length: range + 1 }, (_, i) => startYear + i).filter(y => y % 5 === 0).map(y => (
          <line key={y} x1={x(y)} x2={x(y)} y1={pad.top} y2={h - pad.bottom}
            stroke="rgba(0,0,0,0.10)" strokeWidth={1} />
        ))}

        {/* CRQC danger zone */}
        <rect x={x(crqcEarlyYear)} y={pad.top}
          width={x(crqcLateYear) - x(crqcEarlyYear)} height={chartH}
          fill="rgba(220,38,38,0.12)" rx={4} />
        <line x1={x(crqcEarlyYear)} x2={x(crqcEarlyYear)} y1={pad.top} y2={pad.top + chartH}
          stroke={T.critical} strokeWidth={1.5} strokeDasharray="4,3" />
        <line x1={x(crqcLateYear)} x2={x(crqcLateYear)} y1={pad.top} y2={pad.top + chartH}
          stroke={T.critical} strokeWidth={1.5} strokeDasharray="4,3" />
        <text x={(x(crqcEarlyYear) + x(crqcLateYear)) / 2} y={pad.top + 16}
          fill={T.critical} fontSize={9} fontFamily={T.mono} textAnchor="middle" fontWeight={700}>
          CRQC THREAT WINDOW
        </text>

        {/* Migration bar */}
        <rect x={x(currentYear)} y={pad.top + chartH * 0.4}
          width={Math.max(0, x(migCompYear) - x(currentYear))} height={chartH * 0.22}
          fill={T.cyan} rx={3} opacity={0.7} />
        <text x={x(currentYear) + 4} y={pad.top + chartH * 0.4 + 14}
          fill="#fff" fontSize={8} fontFamily={T.mono} fontWeight={600}>
          MIGRATION
        </text>

        {/* Migration completion marker */}
        <line x1={x(migCompYear)} x2={x(migCompYear)} y1={pad.top + chartH * 0.3}
          y2={pad.top + chartH * 0.75} stroke={T.cyan} strokeWidth={2} />
        <text x={x(migCompYear)} y={pad.top + chartH * 0.25}
          fill={T.cyan} fontSize={8} fontFamily={T.mono} textAnchor="middle" fontWeight={700}>
          ~{Math.round(migCompYear)}
        </text>

        {/* Safety margin / gap bracket */}
        {migCompYear < crqcEarlyYear && (
          <>
            <line x1={x(migCompYear)} x2={x(crqcEarlyYear)}
              y1={pad.top + chartH * 0.78} y2={pad.top + chartH * 0.78}
              stroke={marginColor} strokeWidth={1.5} />
            <text x={(x(migCompYear) + x(crqcEarlyYear)) / 2} y={pad.top + chartH * 0.92}
              fill={marginColor} fontSize={8} fontFamily={T.mono} textAnchor="middle" fontWeight={700}>
              {marginLabel}
            </text>
          </>
        )}
        {migCompYear >= crqcEarlyYear && (
          <text x={x(migCompYear) + 4} y={pad.top + chartH * 0.92}
            fill={T.critical} fontSize={8} fontFamily={T.mono} fontWeight={700}>
            {marginLabel} — AT RISK
          </text>
        )}

        {/* Today marker */}
        <line x1={x(currentYear)} x2={x(currentYear)} y1={pad.top - 5} y2={pad.top + chartH + 5}
          stroke={T.ready} strokeWidth={2} />
        <circle cx={x(currentYear)} cy={pad.top - 5} r={3} fill={T.ready} />
        <text x={x(currentYear)} y={pad.top - 10}
          fill={T.ready} fontSize={8} fontFamily={T.mono} textAnchor="middle" fontWeight={700}>
          TODAY
        </text>

        {/* X axis labels */}
        {Array.from({ length: range + 1 }, (_, i) => startYear + i).filter(y => y % 5 === 0 || y === currentYear).map(y => (
          <text key={y} x={x(y)} y={h - pad.bottom + 16}
            fill={T.textMuted} fontSize={9} fontFamily={T.mono} textAnchor="middle">
            {y}
          </text>
        ))}
      </svg>
    </div>
  );
}

// ── SVG Probability Curve ───────────────────────────────────────────────────
function ProbabilityCurve({ model, crqcShift }) {
  const containerRef = useRef(null);
  const [width, setWidth] = useState(700);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const e of entries) setWidth(e.contentRect.width);
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const h = 200;
  const pad = { left: 50, right: 20, top: 20, bottom: 35 };
  const chartW = width - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;
  const startYear = 2025;
  const endYear = 2040;
  const range = endYear - startYear;

  const x = (year) => pad.left + ((year - startYear) / range) * chartW;
  const y = (prob) => pad.top + chartH - prob * chartH;

  const shift = crqcShift || 0;
  const shiftedCurve = GRI_CURVE.map(p => ({
    year: p.year + shift,
    low: p.low,
    mid: p.mid,
    high: p.high,
  })).filter(p => p.year >= startYear && p.year <= endYear);

  const makePath = (key) => shiftedCurve.map((p, i) =>
    `${i === 0 ? 'M' : 'L'}${x(p.year).toFixed(1)},${y(p[key]).toFixed(1)}`
  ).join(' ');

  const areaPath = shiftedCurve.map((p, i) =>
    `${i === 0 ? 'M' : 'L'}${x(p.year).toFixed(1)},${y(p.high).toFixed(1)}`
  ).join(' ') + shiftedCurve.slice().reverse().map(p =>
    `L${x(p.year).toFixed(1)},${y(p.low).toFixed(1)}`
  ).join('') + 'Z';

  const migCompYear = model.migrationCompleteYear;
  // Interpolate readiness: 0 at currentYear, 1 at migCompYear
  const readinessPoints = shiftedCurve.map(p => {
    const progress = Math.max(0, Math.min(1, (p.year - 2026) / model.migrationYears));
    return { year: p.year, readiness: progress };
  });
  const readinessPath = readinessPoints.map((p, i) =>
    `${i === 0 ? 'M' : 'L'}${x(p.year).toFixed(1)},${y(p.readiness).toFixed(1)}`
  ).join(' ');

  return (
    <div ref={containerRef} style={{ width: '100%' }}>
      <svg width={width} height={h} style={{ display: 'block' }}>
        {/* Y axis grid */}
        {[0, 0.25, 0.5, 0.75, 1.0].map(v => (
          <g key={v}>
            <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)}
              stroke="rgba(0,0,0,0.08)" strokeWidth={1} />
            <text x={pad.left - 6} y={y(v) + 3}
              fill={T.textMuted} fontSize={8} fontFamily={T.mono} textAnchor="end">
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}

        {/* Probability band */}
        <path d={areaPath} fill="rgba(220,38,38,0.1)" />

        {/* Low/mid/high curves */}
        <path d={makePath('low')} fill="none" stroke={T.critical} strokeWidth={1}
          strokeDasharray="3,3" opacity={0.5} />
        <path d={makePath('mid')} fill="none" stroke={T.critical} strokeWidth={2} />
        <path d={makePath('high')} fill="none" stroke={T.critical} strokeWidth={1}
          strokeDasharray="3,3" opacity={0.5} />

        {/* Readiness overlay */}
        <path d={readinessPath} fill="none" stroke={T.cyan} strokeWidth={2} strokeDasharray="6,3" />

        {/* Migration completion vertical */}
        <line x1={x(migCompYear)} x2={x(migCompYear)} y1={pad.top} y2={h - pad.bottom}
          stroke={T.cyan} strokeWidth={1} strokeDasharray="4,4" opacity={0.6} />

        {/* Legend */}
        <rect x={width - pad.right - 160} y={pad.top + 4} width={155} height={48} rx={4}
          fill="rgba(0,0,0,0.6)" />
        <line x1={width - pad.right - 150} x2={width - pad.right - 130}
          y1={pad.top + 18} y2={pad.top + 18} stroke={T.critical} strokeWidth={2} />
        <text x={width - pad.right - 125} y={pad.top + 21}
          fill={T.textMuted} fontSize={8} fontFamily={T.mono}>CRQC Probability (GRI)</text>
        <line x1={width - pad.right - 150} x2={width - pad.right - 130}
          y1={pad.top + 34} y2={pad.top + 34} stroke={T.cyan} strokeWidth={2} strokeDasharray="6,3" />
        <text x={width - pad.right - 125} y={pad.top + 37}
          fill={T.textMuted} fontSize={8} fontFamily={T.mono}>Migration Readiness</text>
        <line x1={width - pad.right - 150} x2={width - pad.right - 130}
          y1={pad.top + 46} y2={pad.top + 46} stroke={T.critical} strokeWidth={1} strokeDasharray="3,3" opacity={0.5} />

        {/* X axis labels */}
        {Array.from({ length: range + 1 }, (_, i) => startYear + i).filter(yr => yr % 5 === 0).map(yr => (
          <text key={yr} x={x(yr)} y={h - pad.bottom + 14}
            fill={T.textMuted} fontSize={9} fontFamily={T.mono} textAnchor="middle">
            {yr}
          </text>
        ))}
      </svg>
    </div>
  );
}

// ── Risk Score Gauge ────────────────────────────────────────────────────────
function RiskGauge({ score, confidence }) {
  const color = score >= 70 ? T.critical : score >= 40 ? T.warning : T.ready;
  const r = 58;
  const stroke = 8;
  const circ = Math.PI * r;
  const dashOffset = circ - (score / 100) * circ;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
      <svg width={140} height={80} viewBox="0 0 140 80">
        {/* Background arc */}
        <path d={`M ${70 - r} 72 A ${r} ${r} 0 0 1 ${70 + r} 72`}
          fill="none" stroke="rgba(0,0,0,0.10)" strokeWidth={stroke} strokeLinecap="round" />
        {/* Score arc */}
        <path d={`M ${70 - r} 72 A ${r} ${r} 0 0 1 ${70 + r} 72`}
          fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${circ}`}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.8s ease' }} />
        {/* Score text */}
        <text x={70} y={58} fill={color} fontSize={28} fontFamily={T.mono}
          textAnchor="middle" fontWeight={800}>{score}</text>
        <text x={70} y={73} fill={T.textMuted} fontSize={9} fontFamily={T.mono}
          textAnchor="middle">/100 RISK</text>
      </svg>
      <div style={{
        fontSize: '0.7rem', fontFamily: T.mono, color: T.textMuted,
        display: 'flex', alignItems: 'center', gap: '0.3rem',
      }}>
        <Target size={11} /> {confidence}% confidence
      </div>
    </div>
  );
}

// ── What-If Scenario Panel ──────────────────────────────────────────────────
function WhatIfPanel({ baseFeatures, onOverrideChange }) {
  const [scenarios, setScenarios] = useState({
    tls13Full: false,
    hybridPQC: false,
    crqcEarly: false,
  });

  // Compute overrides from scenarios and notify parent via useEffect
  // This avoids calling setState during another component's render
  useEffect(() => {
    const overrides = {};
    if (scenarios.tls13Full) overrides.tls13Pct = 100;
    if (scenarios.hybridPQC) {
      overrides.rsa2048Pct = 0;
      overrides.ed25519Pct = (baseFeatures.ed25519Pct || 0) + 30;
      overrides.hndlBinary = 0;
    }
    if (scenarios.crqcEarly) overrides.crqcShift = -2;
    onOverrideChange(overrides);
  }, [scenarios, baseFeatures.ed25519Pct, onOverrideChange]);

  const toggleScenario = useCallback((key) => {
    setScenarios(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const scenarioDefs = [
    {
      key: 'tls13Full',
      label: 'Upgrade to TLS 1.3 everywhere',
      icon: Shield,
      desc: 'All endpoints migrated to TLS 1.3',
    },
    {
      key: 'hybridPQC',
      label: 'Adopt hybrid PQC key exchange',
      icon: Zap,
      desc: 'ML-KEM + X25519 hybrid on all endpoints',
    },
    {
      key: 'crqcEarly',
      label: 'CRQC arrives 2 years earlier',
      icon: AlertTriangle,
      desc: 'Threat window shifts to 2028–2033',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {scenarioDefs.map(s => {
        const active = scenarios[s.key];
        const Icon = s.icon;
        return (
          <button key={s.key} onClick={() => toggleScenario(s.key)} style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            background: active ? 'rgba(8,145,178,0.1)' : 'rgba(0,0,0,0.03)',
            border: `1px solid ${active ? 'rgba(8,145,178,0.35)' : 'rgba(0,0,0,0.10)'}`,
            borderRadius: '8px', padding: '0.75rem 1rem', cursor: 'pointer',
            transition: 'all 0.2s', width: '100%', textAlign: 'left',
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: '8px',
              background: active ? 'rgba(8,145,178,0.2)' : 'rgba(0,0,0,0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <Icon size={16} style={{ color: active ? T.cyan : T.textMuted }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: '0.8rem', fontWeight: 600,
                color: active ? T.cyan : T.textPrimary,
              }}>
                {s.label}
              </div>
              <div style={{ fontSize: '0.7rem', color: T.textMuted, marginTop: '0.15rem' }}>
                {s.desc}
              </div>
            </div>
            <div style={{
              width: 36, height: 20, borderRadius: '10px',
              background: active ? T.cyan : 'rgba(0,0,0,0.15)',
              position: 'relative', transition: 'background 0.2s', flexShrink: 0,
            }}>
              <div style={{
                width: 16, height: 16, borderRadius: '50%', background: active ? '#fff' : '#888',
                position: 'absolute', top: 2,
                left: active ? 18 : 2, transition: 'left 0.2s',
              }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ── Factor Breakdown ────────────────────────────────────────────────────────
function FactorBreakdown({ factors, baseFactors }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {factors.map((f, i) => {
        const impactColor = f.impact === 'positive' ? T.ready : f.impact === 'negative' ? T.critical : T.warning;
        const baseFactor = baseFactors?.[i];
        const changed = baseFactor && JSON.stringify(f) !== JSON.stringify(baseFactor);

        return (
          <div key={f.name} style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            padding: '0.5rem 0', borderBottom: '1px solid rgba(0,0,0,0.06)',
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%', background: impactColor, flexShrink: 0,
            }} />
            <div style={{ flex: 1, fontSize: '0.78rem', color: T.textPrimary }}>{f.name}</div>
            <div style={{
              fontSize: '0.78rem', fontFamily: T.mono, fontWeight: 600,
              color: changed ? T.cyan : impactColor,
            }}>
              {typeof f.value === 'number' ? f.value : f.value}{f.unit}
              {changed && (
                <span style={{ fontSize: '0.65rem', color: T.cyan, marginLeft: '0.3rem' }}>
                  (modified)
                </span>
              )}
            </div>
            <div style={{
              fontSize: '0.65rem', color: T.textMuted, fontFamily: T.mono, width: '28px', textAlign: 'right',
            }}>
              {f.weight}%
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
export default function QuantumRiskPredictor({ scanData }) {
  const [overrides, setOverrides] = useState({});
  const [expandedSections, setExpandedSections] = useState({
    timeline: true,
    probability: true,
    whatif: true,
    insight: true,
  });

  const toggleSection = (key) => setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));

  const features = useMemo(() => extractFeatures(scanData), [scanData]);
  const baseModel = useMemo(() => computeRiskModel(features), [features]);
  const model = useMemo(() => computeRiskModel(features, overrides), [features, overrides]);

  const insightText = useMemo(
    () => generateInsight(scanData?.domain, scanData?.bankQms, model),
    [scanData?.domain, scanData?.bankQms, model]
  );

  const hasOverrides = Object.keys(overrides).length > 0;
  const scoreDelta = model.riskScore - baseModel.riskScore;

  if (!scanData) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem', color: T.textMuted }}>
        <Brain size={24} style={{ opacity: 0.4 }} />
        <div style={{ fontSize: '0.85rem', marginTop: '0.5rem' }}>
          No scan data available for risk prediction.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '1rem',
      }}>
        <SectionLabel icon={Brain} text="ML-Powered Quantum Risk Predictor" />
        {hasOverrides && (
          <div style={{
            fontSize: '0.7rem', fontFamily: T.mono, color: T.cyan,
            background: 'rgba(8,145,178,0.1)', padding: '0.3rem 0.75rem',
            borderRadius: '6px', border: '1px solid rgba(8,145,178,0.25)',
            display: 'flex', alignItems: 'center', gap: '0.4rem',
          }}>
            <Sliders size={11} />
            SCENARIO ACTIVE — {scoreDelta > 0 ? '+' : ''}{scoreDelta} risk delta
          </div>
        )}
      </div>

      {/* Top row: Risk Score + Key Metrics */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '1rem',
      }}>
        {/* Risk Score Gauge */}
        <Card>
          <RiskGauge score={model.riskScore} confidence={model.confidence} />
          {hasOverrides && (
            <div style={{
              textAlign: 'center', marginTop: '0.5rem', fontSize: '0.7rem',
              fontFamily: T.mono, color: scoreDelta < 0 ? T.ready : T.critical,
            }}>
              {scoreDelta < 0 ? '\u25BC' : '\u25B2'} {Math.abs(scoreDelta)} from baseline ({baseModel.riskScore})
            </div>
          )}
        </Card>

        {/* Key Metrics */}
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[
              { label: 'Years Until Vulnerable', value: `~${model.yearsUntilVulnerable}yr`, icon: Clock, color: model.yearsUntilVulnerable <= 5 ? T.critical : model.yearsUntilVulnerable <= 8 ? T.warning : T.ready },
              { label: 'Migration Time', value: `${model.migrationYears}yr`, icon: TrendingUp, color: T.cyan },
              { label: 'Safety Margin', value: `${model.safetyMargin > 0 ? '+' : ''}${model.safetyMargin}yr`, icon: Shield, color: model.safetyMargin >= 2 ? T.ready : model.safetyMargin >= 0 ? T.warning : T.critical },
              { label: 'CRQC 50% Year', value: `~${model.crqcMidYear}`, icon: Target, color: T.critical },
            ].map(m => (
              <div key={m.label} style={{
                display: 'flex', alignItems: 'center', gap: '0.6rem',
                padding: '0.4rem 0', borderBottom: '1px solid rgba(0,0,0,0.06)',
              }}>
                <m.icon size={14} style={{ color: m.color, flexShrink: 0 }} />
                <span style={{ fontSize: '0.72rem', color: T.textMuted, flex: 1 }}>{m.label}</span>
                <span style={{ fontSize: '0.85rem', fontFamily: T.mono, fontWeight: 700, color: m.color }}>
                  {m.value}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Factor Breakdown */}
        <Card style={{ gridColumn: 'span 1' }}>
          <div style={{
            fontSize: '0.68rem', color: T.textMuted, fontFamily: T.mono,
            letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '0.75rem',
          }}>
            Risk Factor Breakdown
          </div>
          <FactorBreakdown factors={model.factors} baseFactors={hasOverrides ? baseModel.factors : null} />
        </Card>
      </div>

      {/* Risk Timeline */}
      <Card>
        <SectionHeader sectionKey="timeline" icon={TrendingUp} title="CRQC Risk Timeline" badge="2025–2040" expanded={expandedSections.timeline} onToggle={toggleSection} />
        {expandedSections.timeline && (
          <div style={{ marginTop: '0.5rem' }}>
            <RiskTimeline model={model} crqcShift={overrides.crqcShift || 0} />
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '0.75rem',
              justifyContent: 'center',
            }}>
              {[
                { color: T.ready, label: 'Today' },
                { color: T.cyan, label: 'Migration Period' },
                { color: T.critical, label: 'CRQC Threat Window', dashed: true },
              ].map(l => (
                <div key={l.label} style={{
                  display: 'flex', alignItems: 'center', gap: '0.4rem',
                  fontSize: '0.68rem', color: T.textMuted, fontFamily: T.mono,
                }}>
                  <div style={{
                    width: 16, height: 2, background: l.color,
                    borderTop: l.dashed ? `2px dashed ${l.color}` : 'none',
                    ...(l.dashed ? { background: 'none' } : {}),
                  }} />
                  {l.label}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Probability Curve */}
      <Card>
        <SectionHeader sectionKey="probability" icon={TrendingUp} title="CRQC Probability vs Migration Readiness" badge="GRI 2024" expanded={expandedSections.probability} onToggle={toggleSection} />
        {expandedSections.probability && (
          <div style={{ marginTop: '0.5rem' }}>
            <ProbabilityCurve model={model} crqcShift={overrides.crqcShift || 0} />
          </div>
        )}
      </Card>

      {/* What-If Scenarios */}
      <Card>
        <SectionHeader sectionKey="whatif" icon={Sliders} title="What-If Scenario Analysis" badge="INTERACTIVE" expanded={expandedSections.whatif} onToggle={toggleSection} />
        {expandedSections.whatif && (
          <div style={{ marginTop: '0.5rem' }}>
            <WhatIfPanel
              baseFeatures={features}
              onOverrideChange={setOverrides}
            />
            {hasOverrides && (
              <div style={{
                marginTop: '1rem', padding: '0.75rem 1rem', borderRadius: '8px',
                background: scoreDelta < 0 ? 'rgba(34,197,94,0.08)' : 'rgba(220,38,38,0.08)',
                border: `1px solid ${scoreDelta < 0 ? 'rgba(34,197,94,0.2)' : 'rgba(220,38,38,0.2)'}`,
                display: 'flex', alignItems: 'center', gap: '0.75rem',
              }}>
                <div style={{
                  fontSize: '1.4rem', fontFamily: T.mono, fontWeight: 800,
                  color: scoreDelta < 0 ? T.ready : T.critical,
                }}>
                  {scoreDelta < 0 ? '\u25BC' : '\u25B2'}{Math.abs(scoreDelta)}
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: T.textPrimary }}>
                    Risk Score: {baseModel.riskScore} → {model.riskScore}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: T.textMuted, marginTop: '0.15rem' }}>
                    Safety margin: {baseModel.safetyMargin}yr → {model.safetyMargin}yr
                    {model.safetyMargin > baseModel.safetyMargin
                      ? ` (+${(model.safetyMargin - baseModel.safetyMargin).toFixed(1)}yr)`
                      : model.safetyMargin < baseModel.safetyMargin
                        ? ` (${(model.safetyMargin - baseModel.safetyMargin).toFixed(1)}yr)`
                        : ''}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* AI Insight Summary */}
      <Card>
        <SectionHeader sectionKey="insight" icon={Brain} title="AI Insight Summary" badge="AUTO-GENERATED" expanded={expandedSections.insight} onToggle={toggleSection} />
        {expandedSections.insight && (
          <div style={{
            marginTop: '0.5rem', padding: '1rem',
            background: 'rgba(8,145,178,0.04)',
            borderRadius: '8px', border: '1px solid rgba(8,145,178,0.12)',
          }}>
            <div style={{
              fontSize: '0.8rem', lineHeight: 1.7, color: T.textPrimary,
              fontFamily: T.mono,
            }}>
              {insightText}
            </div>
            <div style={{
              marginTop: '0.75rem', fontSize: '0.65rem', color: T.textMuted,
              fontFamily: T.mono, display: 'flex', alignItems: 'center', gap: '0.4rem',
            }}>
              <Brain size={10} /> Model: CryptoPulse QRP v1.0 | Data sources: GRI 2024, NIST IR 8547, RBI Guidelines |
              Confidence: {model.confidence}%
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
