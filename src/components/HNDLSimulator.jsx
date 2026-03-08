import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Skull, Shield, Zap, Clock, DollarSign, AlertTriangle, TrendingUp, Target, Radio, Eye, Lock, Unlock } from 'lucide-react';

// ── Theme ────────────────────────────────────────────────────────────────────
const T = {
  bg: '#0a0a0a',
  surface: 'rgba(18,18,18,0.95)',
  surfaceBorder: 'rgba(255,255,255,0.06)',
  cyan: '#0891b2',
  cyanGlow: 'rgba(8,145,178,0.3)',
  red: '#dc2626',
  redGlow: 'rgba(220,38,38,0.25)',
  orange: '#f59e0b',
  green: '#22c55e',
  text: '#e5e5e5',
  muted: '#737373',
  dim: '#525252',
  mono: "'JetBrains Mono', 'Fira Code', monospace",
};

const card = {
  background: T.surface,
  border: `1px solid ${T.surfaceBorder}`,
  borderRadius: '16px',
  padding: '1.5rem',
  position: 'relative',
  overflow: 'hidden',
};

const sectionLabel = {
  color: T.muted,
  fontSize: '0.7rem',
  fontFamily: T.mono,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  marginBottom: '1rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n) => {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e7) return (n / 1e7).toFixed(1) + ' Cr';
  if (n >= 1e5) return (n / 1e5).toFixed(1) + ' L';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return n.toLocaleString('en-IN');
};

const inr = (n) => {
  if (n >= 1e7) return '₹' + (n / 1e7).toFixed(0) + ' Cr';
  if (n >= 1e5) return '₹' + (n / 1e5).toFixed(1) + ' L';
  return '₹' + n.toLocaleString('en-IN');
};

// GRI CRQC cumulative probability
const CRQC_PROB = {
  2026: 0.03, 2027: 0.05, 2028: 0.075, 2029: 0.12, 2030: 0.20,
  2031: 0.265, 2032: 0.34, 2033: 0.42, 2034: 0.50, 2035: 0.50,
  2036: 0.58, 2037: 0.65, 2038: 0.72,
};

// ── Section 1: Live HNDL Attack Visualization ────────────────────────────────
function AttackVisualization({ domain, hndlStatus }) {
  const [tick, setTick] = useState(0);
  const [phase, setPhase] = useState(0); // 0=harvest, 1=store, 2=crqc, 3=decrypt
  const rafRef = useRef(null);
  const startRef = useRef(Date.now());

  useEffect(() => {
    const animate = () => {
      setTick(Date.now() - startRef.current);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // Auto-advance phases
  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 4000),
      setTimeout(() => setPhase(2), 8000),
      setTimeout(() => setPhase(3), 12000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const t = tick / 1000; // seconds

  // SVG dimensions
  const W = 800, H = 300;

  // Nodes
  const bankX = 200, bankY = 100;
  const custX = 600, custY = 100;
  const advX = 100, advY = 250;
  const storeX = 400, storeY = 250;

  // Packets flowing bank -> customer
  const packets = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 6; i++) {
      arr.push({ id: i, offset: i * 0.35 });
    }
    return arr;
  }, []);

  const phaseLabels = ['HARVESTING', 'STORING', 'CRQC ARRIVES', 'DECRYPTING ALL'];
  const phaseColors = [T.orange, T.cyan, T.red, T.red];

  return (
    <div style={{ ...card, marginBottom: '1.5rem' }}>
      <div style={sectionLabel}>
        <Eye size={14} style={{ color: T.red }} /> LIVE HNDL ATTACK SIMULATION
        <span style={{
          marginLeft: 'auto', fontSize: '0.65rem', padding: '2px 8px',
          background: hndlStatus === 'OPEN' ? T.redGlow : 'rgba(34,197,94,0.15)',
          color: hndlStatus === 'OPEN' ? T.red : T.green,
          borderRadius: '4px', fontWeight: 700,
        }}>
          HNDL: {hndlStatus || 'UNKNOWN'}
        </span>
      </div>

      {/* Phase indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <Radio size={12} style={{ color: phaseColors[phase], animation: 'pulse 1s infinite' }} />
        <span style={{ fontFamily: T.mono, fontSize: '0.75rem', color: phaseColors[phase], fontWeight: 700 }}>
          PHASE {phase + 1}: {phaseLabels[phase]}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', maxHeight: '320px' }}>
        <defs>
          <radialGradient id="advGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={T.red} stopOpacity="0.3" />
            <stop offset="100%" stopColor={T.red} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bankGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={T.cyan} stopOpacity="0.2" />
            <stop offset="100%" stopColor={T.cyan} stopOpacity="0" />
          </radialGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={T.cyan} stopOpacity="0.8" />
            <stop offset="100%" stopColor={T.cyan} stopOpacity="0.3" />
          </linearGradient>
          {/* Animated dash for intercept line */}
          <linearGradient id="interceptGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={T.red} stopOpacity="0.9" />
            <stop offset="100%" stopColor={T.red} stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* Background grid */}
        {Array.from({ length: 20 }).map((_, i) => (
          <line key={`gv${i}`} x1={i * 40} y1={0} x2={i * 40} y2={H}
            stroke="rgba(255,255,255,0.02)" strokeWidth="1" />
        ))}
        {Array.from({ length: 8 }).map((_, i) => (
          <line key={`gh${i}`} x1={0} y1={i * 40} x2={W} y2={i * 40}
            stroke="rgba(255,255,255,0.02)" strokeWidth="1" />
        ))}

        {/* Connection line: Bank -> Customer */}
        <line x1={bankX + 50} y1={bankY} x2={custX - 50} y2={custY}
          stroke="url(#lineGrad)" strokeWidth="2" strokeDasharray="6 4" />

        {/* Animated packets flowing bank -> customer */}
        {packets.map((pkt) => {
          const progress = ((t * 0.25 + pkt.offset) % 1);
          const px = bankX + 50 + (custX - bankX - 100) * progress;
          const py = bankY;
          const opacity = 0.6 + 0.4 * Math.sin(t * 3 + pkt.id);
          return (
            <g key={pkt.id}>
              <rect x={px - 8} y={py - 6} width={16} height={12} rx={2}
                fill={T.cyan} opacity={opacity * 0.8} filter="url(#glow)" />
              <text x={px} y={py + 1} textAnchor="middle" fontSize="6"
                fill="#fff" fontFamily={T.mono} opacity={opacity}>
                TLS
              </text>
            </g>
          );
        })}

        {/* Intercept lines: mid-traffic -> adversary -> storage */}
        {phase >= 0 && packets.map((pkt) => {
          const progress = ((t * 0.25 + pkt.offset) % 1);
          const px = bankX + 50 + (custX - bankX - 100) * progress;
          if (progress > 0.3 && progress < 0.6) {
            const interceptProgress = ((t * 0.5 + pkt.id * 0.2) % 1);
            const ix = px + (advX - px) * interceptProgress * 0.5;
            const iy = bankY + (advY - bankY) * interceptProgress * 0.5;
            return (
              <g key={`int-${pkt.id}`}>
                <line x1={px} y1={bankY} x2={ix} y2={iy}
                  stroke={T.red} strokeWidth="1" strokeDasharray="3 3"
                  opacity={0.5 + 0.3 * Math.sin(t * 4 + pkt.id)} />
                <rect x={ix - 5} y={iy - 4} width={10} height={8} rx={1}
                  fill={T.red} opacity={0.6} />
              </g>
            );
          }
          return null;
        })}

        {/* Storage line: adversary -> storage */}
        {phase >= 1 && (
          <line x1={advX + 30} y1={advY - 10} x2={storeX - 30} y2={storeY - 10}
            stroke={T.orange} strokeWidth="1.5" strokeDasharray="4 4"
            opacity={0.5 + 0.3 * Math.sin(t * 2)}>
            <animate attributeName="stroke-dashoffset" from="0" to="-16" dur="1s" repeatCount="indefinite" />
          </line>
        )}

        {/* Decrypt burst from storage */}
        {phase >= 3 && (
          <g>
            <circle cx={storeX} cy={storeY - 10} r={20 + 10 * Math.sin(t * 3)}
              fill="none" stroke={T.red} strokeWidth="2"
              opacity={0.3 + 0.3 * Math.sin(t * 5)} />
            <circle cx={storeX} cy={storeY - 10} r={35 + 15 * Math.sin(t * 2)}
              fill="none" stroke={T.red} strokeWidth="1"
              opacity={0.15 + 0.15 * Math.sin(t * 4)} />
          </g>
        )}

        {/* ADVERSARY NODE */}
        <circle cx={advX} cy={advY - 10} r={32} fill="url(#advGlow)" />
        <circle cx={advX} cy={advY - 10} r={24} fill="rgba(220,38,38,0.1)"
          stroke={T.red} strokeWidth="2" opacity={0.7 + 0.3 * Math.sin(t * 2)} />
        <text x={advX} y={advY - 12} textAnchor="middle" fontSize="14" fill={T.red}>
          ☠
        </text>
        <text x={advX} y={advY + 24} textAnchor="middle" fontSize="8"
          fill={T.red} fontFamily={T.mono} fontWeight="700">
          NATION-STATE APT
        </text>
        <text x={advX} y={advY + 35} textAnchor="middle" fontSize="7"
          fill={T.muted} fontFamily={T.mono}>
          Quantum-Capable
        </text>

        {/* BANK NODE */}
        <circle cx={bankX} cy={bankY} r={32} fill="url(#bankGlow)" />
        <circle cx={bankX} cy={bankY} r={24} fill="rgba(8,145,178,0.1)"
          stroke={T.cyan} strokeWidth="2" />
        <text x={bankX} y={bankY - 4} textAnchor="middle" fontSize="10" fill={T.cyan}>
          🏦
        </text>
        <text x={bankX} y={bankY + 8} textAnchor="middle" fontSize="7"
          fill={T.cyan} fontFamily={T.mono} fontWeight="600">
          BANK
        </text>
        <text x={bankX} y={bankY + 40} textAnchor="middle" fontSize="7"
          fill={T.muted} fontFamily={T.mono}>
          {domain || 'pnb.co.in'}
        </text>

        {/* CUSTOMER NODE */}
        <circle cx={custX} cy={custY} r={24} fill="rgba(34,197,94,0.1)"
          stroke={T.green} strokeWidth="2" />
        <text x={custX} y={custY - 2} textAnchor="middle" fontSize="11" fill={T.green}>
          👤
        </text>
        <text x={custX} y={custY + 10} textAnchor="middle" fontSize="7"
          fill={T.green} fontFamily={T.mono} fontWeight="600">
          CUSTOMER
        </text>

        {/* STORAGE NODE */}
        {phase >= 1 && (
          <g>
            <rect x={storeX - 28} y={storeY - 30} width={56} height={40} rx={6}
              fill={phase >= 3 ? 'rgba(220,38,38,0.15)' : 'rgba(245,158,11,0.1)'}
              stroke={phase >= 3 ? T.red : T.orange} strokeWidth="1.5" />
            <text x={storeX} y={storeY - 10} textAnchor="middle" fontSize="12"
              fill={phase >= 3 ? T.red : T.orange}>
              {phase >= 3 ? '🔓' : '💾'}
            </text>
            <text x={storeX} y={storeY + 20} textAnchor="middle" fontSize="7"
              fill={phase >= 3 ? T.red : T.orange} fontFamily={T.mono} fontWeight="600">
              {phase >= 3 ? 'DECRYPTED' : 'STORED DATA'}
            </text>
            <text x={storeX} y={storeY + 31} textAnchor="middle" fontSize="6.5"
              fill={T.muted} fontFamily={T.mono}>
              {phase >= 3 ? 'ALL RECORDS EXPOSED' : `${Math.floor(t * 12)} GB captured`}
            </text>
          </g>
        )}

        {/* CRQC indicator */}
        {phase >= 2 && (
          <g>
            <rect x={580} y={200} width={100} height={50} rx={6}
              fill="rgba(220,38,38,0.1)" stroke={T.red} strokeWidth="1.5"
              opacity={0.6 + 0.4 * Math.sin(t * 3)} />
            <text x={630} y={218} textAnchor="middle" fontSize="8"
              fill={T.red} fontFamily={T.mono} fontWeight="700">
              ⚛ CRQC ONLINE
            </text>
            <text x={630} y={232} textAnchor="middle" fontSize="7"
              fill={T.muted} fontFamily={T.mono}>
              4000+ logical qubits
            </text>
            <text x={630} y={244} textAnchor="middle" fontSize="7"
              fill={T.red} fontFamily={T.mono}>
              RSA-2048: 8 hours
            </text>
          </g>
        )}
      </svg>

      {/* Timeline bar */}
      <div style={{
        display: 'flex', alignItems: 'stretch', marginTop: '0.75rem',
        borderRadius: '8px', overflow: 'hidden', height: '36px',
        border: `1px solid ${T.surfaceBorder}`,
      }}>
        {[
          { label: 'Harvest Encrypted Data', icon: '📡', color: T.orange, active: phase >= 0 },
          { label: 'Store for Years', icon: '💾', color: T.cyan, active: phase >= 1 },
          { label: 'CRQC Arrives (~2031)', icon: '⚛️', color: T.red, active: phase >= 2 },
          { label: 'Decrypt Everything', icon: '🔓', color: T.red, active: phase >= 3 },
        ].map((step, i) => (
          <div key={i} style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: '0.35rem', fontSize: '0.65rem', fontFamily: T.mono, fontWeight: 600,
            background: step.active
              ? `linear-gradient(135deg, ${step.color}22, ${step.color}11)`
              : 'rgba(255,255,255,0.02)',
            color: step.active ? step.color : T.dim,
            borderRight: i < 3 ? `1px solid ${T.surfaceBorder}` : 'none',
            transition: 'all 0.5s',
            position: 'relative',
          }}>
            <span style={{ fontSize: '0.8rem' }}>{step.icon}</span>
            <span>{step.label}</span>
            {step.active && i === phase && (
              <div style={{
                position: 'absolute', bottom: 0, left: 0, right: 0, height: '2px',
                background: step.color,
                boxShadow: `0 0 8px ${step.color}`,
              }} />
            )}
          </div>
        ))}
      </div>

      {/* CSS animation */}
      <style>{`
        @keyframes pulse { 0%,100%{opacity:0.4} 50%{opacity:1} }
      `}</style>
    </div>
  );
}

// ── Section 2: Data at Risk Calculator ───────────────────────────────────────
function DataAtRiskCalculator({ scanData }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const iv = setInterval(() => setElapsed(e => e + 1), 50);
    return () => clearInterval(iv);
  }, []);

  // Estimate based on bank type / QMS
  const qms = scanData?.bankQms || 50;
  const isLargeBank = qms > 40;
  const dailyTxns = isLargeBank ? 12_000_000 : 3_000_000;
  const avgRecordBytes = 2400; // account, amount, beneficiary, metadata
  const dailyGB = (dailyTxns * avgRecordBytes) / 1e9;
  const yearlyGB = dailyGB * 365;
  const yearsToCRQC = 5; // ~2031

  // Real-time counter
  const recordsPerSecond = dailyTxns / 86400;
  const currentRecords = Math.floor(elapsed * recordsPerSecond * 0.05); // 50ms intervals

  const stats = [
    { label: 'Daily Transactions', value: fmt(dailyTxns), sub: 'NEFT + RTGS + UPI + IMPS', icon: <TrendingUp size={14} /> },
    { label: 'Daily Data Volume', value: `${dailyGB.toFixed(1)} GB`, sub: 'Account nos, amounts, beneficiary', icon: <Target size={14} /> },
    { label: '1 Year of Harvesting', value: `${yearlyGB.toFixed(0)} GB`, sub: 'All encrypted financial data', icon: <Eye size={14} /> },
    { label: 'By CRQC (~2031)', value: `${(yearlyGB * yearsToCRQC / 1000).toFixed(1)} TB`, sub: 'ALL becomes readable', icon: <Unlock size={14} /> },
  ];

  return (
    <div style={{ ...card, marginBottom: '1.5rem' }}>
      <div style={sectionLabel}>
        <AlertTriangle size={14} style={{ color: T.orange }} /> DATA AT RISK CALCULATOR
      </div>

      {/* Live counter */}
      <div style={{
        background: 'rgba(220,38,38,0.06)', border: `1px solid rgba(220,38,38,0.2)`,
        borderRadius: '12px', padding: '1rem 1.25rem', marginBottom: '1.25rem',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Records harvested since you opened this page
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800, fontFamily: T.mono, color: T.red, marginTop: '0.25rem' }}>
            {currentRecords.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.7rem', color: T.muted, fontFamily: T.mono }}>
            {Math.floor(recordsPerSecond).toLocaleString('en-IN')} records/sec being intercepted
          </div>
        </div>
        <div style={{
          width: '48px', height: '48px', borderRadius: '50%',
          background: T.redGlow, display: 'flex', alignItems: 'center', justifyContent: 'center',
          animation: 'pulse 1.5s infinite',
        }}>
          <Radio size={24} style={{ color: T.red }} />
        </div>
      </div>

      {/* Stats grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
        {stats.map((s, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.02)', border: `1px solid ${T.surfaceBorder}`,
            borderRadius: '10px', padding: '1rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
              <span style={{ color: i >= 2 ? T.red : T.cyan }}>{s.icon}</span>
              <span style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, textTransform: 'uppercase' }}>{s.label}</span>
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: T.mono, color: i >= 2 ? T.red : T.text }}>
              {s.value}
            </div>
            <div style={{ fontSize: '0.65rem', color: T.dim, fontFamily: T.mono, marginTop: '0.25rem' }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Each transaction contains */}
      <div style={{
        marginTop: '1rem', padding: '0.85rem 1rem', borderRadius: '8px',
        background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)',
      }}>
        <div style={{ fontSize: '0.7rem', fontFamily: T.mono, color: T.orange, fontWeight: 600, marginBottom: '0.4rem' }}>
          EACH INTERCEPTED TRANSACTION CONTAINS:
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {['Account Number', 'IFSC Code', 'Amount', 'Beneficiary Name', 'Mobile Number', 'UPI VPA', 'Aadhaar (masked)', 'PAN Reference', 'Timestamp', 'IP Address'].map((item, i) => (
            <span key={i} style={{
              fontSize: '0.65rem', fontFamily: T.mono, padding: '3px 8px',
              background: 'rgba(245,158,11,0.1)', borderRadius: '4px',
              color: T.orange, border: '1px solid rgba(245,158,11,0.2)',
            }}>{item}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Section 3: Mosca's Inequality Visualizer ─────────────────────────────────
function MoscaVisualizer({ scanData }) {
  const qms = scanData?.bankQms || 50;
  // Migration time estimate based on QMS
  const migrationYears = qms >= 70 ? 2 : qms >= 50 ? 4 : qms >= 30 ? 6 : 8;

  const [crqcYear, setCrqcYear] = useState(2031);
  const [selectedClass, setSelectedClass] = useState(0);
  const currentYear = 2026;
  const timeUntilCRQC = crqcYear - currentYear; // Z

  const dataClasses = [
    { name: 'KYC / Aadhaar Data', shelfLife: 25, icon: '🪪', regulation: 'RBI KYC Master Direction — retain for life of account + 5 years' },
    { name: 'Loan Agreements', shelfLife: 20, icon: '📄', regulation: 'Limitation Act — mortgage docs valid 30 years' },
    { name: 'UPI Transactions', shelfLife: 10, icon: '💳', regulation: 'NPCI retention mandate — 10 year audit trail' },
    { name: 'SWIFT Messages', shelfLife: 15, icon: '🌐', regulation: 'SWIFT compliance — 5-year retention + regulatory holds' },
    { name: 'Core Banking Records', shelfLife: 20, icon: '🏦', regulation: 'RBI IT Governance — indefinite for active accounts' },
  ];

  const dc = dataClasses[selectedClass];
  const X = dc.shelfLife;
  const Y = migrationYears;
  const Z = timeUntilCRQC;
  const vulnerable = X + Y > Z;

  // Visual bar widths
  const maxVal = Math.max(X + Y, Z) + 5;
  const barW = 100; // percentage

  return (
    <div style={{ ...card, marginBottom: '1.5rem' }}>
      <div style={sectionLabel}>
        <Clock size={14} style={{ color: T.cyan }} /> MOSCA'S INEQUALITY — WHEN MUST YOU ACT?
      </div>

      <div style={{ fontSize: '0.75rem', color: T.muted, marginBottom: '1.25rem', lineHeight: 1.6 }}>
        If <span style={{ color: T.text, fontWeight: 600 }}>data shelf life (X) + migration time (Y)</span> {'>'} <span style={{ color: T.text, fontWeight: 600 }}>time until CRQC (Z)</span>, you are <span style={{ color: T.red, fontWeight: 700 }}>already too late</span>.
      </div>

      {/* Data class selector */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        {dataClasses.map((dc, i) => (
          <button key={i} onClick={() => setSelectedClass(i)} style={{
            padding: '0.4rem 0.75rem', borderRadius: '8px', border: 'none', cursor: 'pointer',
            fontSize: '0.7rem', fontFamily: T.mono, fontWeight: 600,
            background: selectedClass === i ? 'rgba(8,145,178,0.15)' : 'rgba(255,255,255,0.03)',
            color: selectedClass === i ? T.cyan : T.muted,
            borderWidth: '1px', borderStyle: 'solid',
            borderColor: selectedClass === i ? 'rgba(8,145,178,0.3)' : T.surfaceBorder,
            transition: 'all 0.2s',
          }}>
            {dc.icon} {dc.name}
          </button>
        ))}
      </div>

      {/* Sliders */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.4rem' }}>
            Z — CRQC ARRIVAL YEAR: <span style={{ color: T.text, fontWeight: 700 }}>{crqcYear}</span>
          </div>
          <input type="range" min={2028} max={2038} value={crqcYear}
            onChange={(e) => setCrqcYear(parseInt(e.target.value))}
            style={{ width: '100%', accentColor: T.cyan }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6rem', color: T.dim, fontFamily: T.mono }}>
            <span>2028 (optimistic)</span>
            <span>2038 (conservative)</span>
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.4rem' }}>
            Y — MIGRATION TIME: <span style={{ color: T.text, fontWeight: 700 }}>{migrationYears} years</span>
            <span style={{ fontSize: '0.6rem', color: T.dim }}> (auto from QMS: {qms})</span>
          </div>
          <div style={{
            height: '6px', borderRadius: '3px', marginTop: '0.75rem',
            background: `linear-gradient(90deg, ${T.cyan} ${(migrationYears / 10) * 100}%, rgba(255,255,255,0.05) ${(migrationYears / 10) * 100}%)`,
          }} />
          <div style={{ fontSize: '0.6rem', color: T.dim, fontFamily: T.mono, marginTop: '0.3rem' }}>
            {qms >= 70 ? 'Good QMS → faster migration' : qms >= 40 ? 'Moderate QMS → significant effort' : 'Low QMS → extensive overhaul needed'}
          </div>
        </div>
      </div>

      {/* Visualization bars */}
      <div style={{
        background: 'rgba(255,255,255,0.02)', borderRadius: '12px', padding: '1.25rem',
        border: `1px solid ${T.surfaceBorder}`,
      }}>
        {/* X + Y bar */}
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.4rem' }}>
            X + Y = {X} + {Y} = <span style={{ color: vulnerable ? T.red : T.green, fontWeight: 700 }}>{X + Y} years</span>
          </div>
          <div style={{ height: '28px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', position: 'relative', overflow: 'hidden' }}>
            <div style={{
              position: 'absolute', left: 0, top: 0, bottom: 0,
              width: `${(X / maxVal) * barW}%`,
              background: 'rgba(8,145,178,0.3)',
              borderRadius: '6px 0 0 6px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.6rem', fontFamily: T.mono, color: T.cyan, fontWeight: 600,
            }}>
              X={X}yr
            </div>
            <div style={{
              position: 'absolute', left: `${(X / maxVal) * barW}%`, top: 0, bottom: 0,
              width: `${(Y / maxVal) * barW}%`,
              background: 'rgba(245,158,11,0.3)',
              borderRadius: '0 6px 6px 0',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.6rem', fontFamily: T.mono, color: T.orange, fontWeight: 600,
            }}>
              Y={Y}yr
            </div>
          </div>
        </div>

        {/* Z bar */}
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.4rem' }}>
            Z = <span style={{ color: T.text, fontWeight: 700 }}>{Z} years</span> until CRQC
          </div>
          <div style={{ height: '28px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', position: 'relative', overflow: 'hidden' }}>
            <div style={{
              position: 'absolute', left: 0, top: 0, bottom: 0,
              width: `${(Z / maxVal) * barW}%`,
              background: vulnerable ? 'rgba(220,38,38,0.25)' : 'rgba(34,197,94,0.25)',
              borderRadius: '6px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.6rem', fontFamily: T.mono,
              color: vulnerable ? T.red : T.green, fontWeight: 600,
            }}>
              Z={Z}yr
            </div>
          </div>
        </div>

        {/* Result */}
        <div style={{
          padding: '1rem', borderRadius: '10px', textAlign: 'center',
          background: vulnerable
            ? 'linear-gradient(135deg, rgba(220,38,38,0.12), rgba(220,38,38,0.06))'
            : 'linear-gradient(135deg, rgba(34,197,94,0.12), rgba(34,197,94,0.06))',
          border: `1px solid ${vulnerable ? 'rgba(220,38,38,0.3)' : 'rgba(34,197,94,0.3)'}`,
        }}>
          <div style={{
            fontSize: '1.1rem', fontWeight: 800, fontFamily: T.mono,
            color: vulnerable ? T.red : T.green,
            marginBottom: '0.3rem',
          }}>
            {vulnerable ? '⚠ VULNERABLE NOW — MIGRATION OVERDUE' : '✓ WITHIN SAFE WINDOW'}
          </div>
          <div style={{ fontSize: '0.72rem', color: T.muted, fontFamily: T.mono }}>
            {dc.name}: X({X}) + Y({Y}) = {X + Y} {vulnerable ? '>' : '≤'} Z({Z})
          </div>
          {vulnerable && (
            <div style={{ fontSize: '0.7rem', color: T.red, fontFamily: T.mono, marginTop: '0.4rem', fontWeight: 600 }}>
              You are {X + Y - Z} years overdue. {dc.regulation}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Section 4: Cost of Inaction Calculator ───────────────────────────────────
function CostCalculator({ scanData }) {
  const qms = scanData?.bankQms || 50;
  const migrationCostCr = qms >= 60 ? 45 : qms >= 40 ? 85 : 150; // ₹ crore
  const breachCostCr = 2800; // Based on IBM + RBI penalty framework

  // Expected cost per year based on CRQC probability
  const years = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038];
  const expectedCosts = years.map(y => ({
    year: y,
    prob: CRQC_PROB[y] || 0,
    expectedCost: Math.round((CRQC_PROB[y] || 0) * breachCostCr),
  }));

  // Cumulative expected loss
  let cumulative = 0;
  const cumulativeData = expectedCosts.map(e => {
    cumulative += e.expectedCost;
    return { ...e, cumulative };
  });

  const maxCum = cumulativeData[cumulativeData.length - 1]?.cumulative || 1;
  const roi = Math.round(cumulative / migrationCostCr);

  // SVG chart
  const chartW = 700, chartH = 200, padL = 60, padR = 20, padT = 20, padB = 40;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  return (
    <div style={{ ...card, marginBottom: '1.5rem' }}>
      <div style={sectionLabel}>
        <DollarSign size={14} style={{ color: T.orange }} /> COST OF INACTION — FINANCIAL IMPACT MODEL
      </div>

      {/* ROI headline */}
      <div style={{
        display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem',
      }}>
        <div style={{
          background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)',
          borderRadius: '10px', padding: '1rem', textAlign: 'center',
        }}>
          <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted, textTransform: 'uppercase', marginBottom: '0.3rem' }}>
            Migration Cost (NOW)
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: T.mono, color: T.green }}>
            ₹{migrationCostCr} Cr
          </div>
        </div>
        <div style={{
          background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)',
          borderRadius: '10px', padding: '1rem', textAlign: 'center',
        }}>
          <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted, textTransform: 'uppercase', marginBottom: '0.3rem' }}>
            Expected Breach Cost
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: T.mono, color: T.red }}>
            ₹{breachCostCr} Cr
          </div>
        </div>
        <div style={{
          background: 'rgba(8,145,178,0.06)', border: '1px solid rgba(8,145,178,0.2)',
          borderRadius: '10px', padding: '1rem', textAlign: 'center',
        }}>
          <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted, textTransform: 'uppercase', marginBottom: '0.3rem' }}>
            ROI of PQC Migration
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: T.mono, color: T.cyan }}>
            {roi}x Return
          </div>
          <div style={{ fontSize: '0.6rem', color: T.muted, fontFamily: T.mono }}>
            ₹1 spent saves ₹{roi}
          </div>
        </div>
      </div>

      {/* Cumulative expected loss curve (SVG) */}
      <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.5rem' }}>
        CUMULATIVE EXPECTED LOSS CURVE (₹ CRORE)
      </div>
      <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', maxHeight: '220px' }}>
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac, i) => (
          <g key={i}>
            <line x1={padL} y1={padT + plotH * (1 - frac)} x2={padL + plotW} y2={padT + plotH * (1 - frac)}
              stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
            <text x={padL - 8} y={padT + plotH * (1 - frac) + 3}
              textAnchor="end" fontSize="8" fill={T.dim} fontFamily={T.mono}>
              {Math.round(maxCum * frac)}
            </text>
          </g>
        ))}

        {/* Migration cost line */}
        <line x1={padL} y1={padT + plotH * (1 - migrationCostCr / maxCum)}
          x2={padL + plotW} y2={padT + plotH * (1 - migrationCostCr / maxCum)}
          stroke={T.green} strokeWidth="1.5" strokeDasharray="6 4" opacity="0.6" />
        <text x={padL + plotW + 2} y={padT + plotH * (1 - migrationCostCr / maxCum) + 3}
          fontSize="7" fill={T.green} fontFamily={T.mono}>
          Migration: ₹{migrationCostCr}Cr
        </text>

        {/* Area fill */}
        <path d={
          `M ${padL} ${padT + plotH} ` +
          cumulativeData.map((d, i) => {
            const x = padL + (i / (cumulativeData.length - 1)) * plotW;
            const y = padT + plotH * (1 - d.cumulative / maxCum);
            return `L ${x} ${y}`;
          }).join(' ') +
          ` L ${padL + plotW} ${padT + plotH} Z`
        } fill="url(#costGrad)" />
        <defs>
          <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.red} stopOpacity="0.3" />
            <stop offset="100%" stopColor={T.red} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Line */}
        <path d={
          cumulativeData.map((d, i) => {
            const x = padL + (i / (cumulativeData.length - 1)) * plotW;
            const y = padT + plotH * (1 - d.cumulative / maxCum);
            return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
          }).join(' ')
        } fill="none" stroke={T.red} strokeWidth="2.5" />

        {/* Data points */}
        {cumulativeData.map((d, i) => {
          const x = padL + (i / (cumulativeData.length - 1)) * plotW;
          const y = padT + plotH * (1 - d.cumulative / maxCum);
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={3} fill={T.red} />
              <text x={x} y={padT + plotH + 16} textAnchor="middle"
                fontSize="7.5" fill={T.dim} fontFamily={T.mono}>
                {d.year}
              </text>
              {i % 2 === 0 && (
                <text x={x} y={y - 8} textAnchor="middle"
                  fontSize="7" fill={T.red} fontFamily={T.mono} fontWeight="600">
                  ₹{d.cumulative}Cr
                </text>
              )}
            </g>
          );
        })}

        {/* Axis labels */}
        <text x={padL + plotW / 2} y={chartH - 2} textAnchor="middle"
          fontSize="8" fill={T.muted} fontFamily={T.mono}>
          Year →
        </text>
      </svg>

      {/* Year-by-year breakdown */}
      <div style={{
        marginTop: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '0.5rem',
      }}>
        {[
          { label: 'Year 1 (2026)', prob: CRQC_PROB[2026], cost: Math.round(CRQC_PROB[2026] * breachCostCr) },
          { label: 'Year 5 (2030)', prob: CRQC_PROB[2030], cost: Math.round(CRQC_PROB[2030] * breachCostCr) },
          { label: 'Year 7 (2032)', prob: CRQC_PROB[2032], cost: Math.round(CRQC_PROB[2032] * breachCostCr) },
          { label: 'Year 10 (2035)', prob: CRQC_PROB[2035], cost: Math.round(CRQC_PROB[2035] * breachCostCr) },
        ].map((item, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.02)', border: `1px solid ${T.surfaceBorder}`,
            borderRadius: '8px', padding: '0.75rem', textAlign: 'center',
          }}>
            <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted }}>{item.label}</div>
            <div style={{ fontSize: '1rem', fontWeight: 800, fontFamily: T.mono, color: item.cost > 500 ? T.red : T.orange, marginTop: '0.2rem' }}>
              ₹{item.cost} Cr
            </div>
            <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.dim }}>
              P(CRQC)={(item.prob * 100).toFixed(1)}%
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Section 5: Real-World Attack Scenarios ───────────────────────────────────
function AttackScenarios({ scanData }) {
  const [expandedScenario, setExpandedScenario] = useState(null);

  const scenarios = [
    {
      id: 'A',
      title: 'Intercepted Loan Agreements',
      subtitle: 'Identity Fraud & Property Theft',
      icon: <Skull size={20} />,
      color: T.red,
      severity: 'CRITICAL',
      affectedPopulation: '2.3 Cr loan account holders',
      regulatoryConsequence: 'RBI penalty up to ₹50 Cr + NCLT proceedings',
      description: 'Adversary harvests encrypted loan sanction letters, mortgage documents, and property valuations transmitted between branch and central processing. Post-CRQC decryption reveals complete property details, borrower identity, co-applicant Aadhaar, and collateral documents.',
      attackChain: [
        'Intercept TLS traffic between branch CBS and centralized loan processing',
        'Store encrypted loan packets (avg 340KB per loan document)',
        'Post-CRQC: Decrypt RSA/ECDH key exchange → recover AES session keys',
        'Extract borrower identity, property details, valuation reports',
        'Execute synthetic identity fraud + property title manipulation',
        'File fraudulent mutation orders using stolen identity documents',
      ],
      impact: 'Large-scale property theft, identity fraud affecting millions of borrowers. Average loss per compromised loan: ₹18 lakh.',
    },
    {
      id: 'B',
      title: 'Captured UPI Transactions',
      subtitle: 'Transaction Replay & Financial Fraud',
      icon: <Zap size={20} />,
      color: T.orange,
      severity: 'HIGH',
      affectedPopulation: '8.7 Cr UPI users',
      regulatoryConsequence: 'NPCI debarment + ₹25 Cr penalty + customer compensation',
      description: 'Nation-state actor passively captures UPI transaction traffic between PSP, NPCI switch, and issuer bank. Encrypted TLS sessions contain VPA mappings, device fingerprints, and transaction patterns sufficient for large-scale replay attacks.',
      attackChain: [
        'Tap fiber/network links carrying UPI NPCI switch traffic',
        'Harvest encrypted transaction bundles (~18M transactions/day)',
        'Post-CRQC: Break TLS 1.2 RSA key exchange in batch',
        'Extract VPA ↔ account mappings, device tokens, MPIN patterns',
        'Execute coordinated transaction replay across multiple banks',
        'Drain accounts using harvested credentials + device spoofing',
      ],
      impact: 'Systemic UPI fraud affecting the entire interbank network. Potential for coordinated attack draining accounts across multiple banks simultaneously.',
    },
    {
      id: 'C',
      title: 'Harvested KYC & Aadhaar Data',
      subtitle: 'Synthetic Identity Creation at Scale',
      icon: <Eye size={20} />,
      color: '#a855f7',
      severity: 'CRITICAL',
      affectedPopulation: '11 Cr+ customer records',
      regulatoryConsequence: 'UIDAI blacklist + ₹100 Cr DPDP penalty + criminal prosecution',
      description: 'eKYC and CKYC data transmitted to UIDAI/CERSAI contains biometric references, demographic data, and document images. Post-quantum decryption gives adversary the building blocks for synthetic identity creation at nation-state scale.',
      attackChain: [
        'Intercept eKYC API calls between bank and UIDAI/CKYC registry',
        'Capture encrypted biometric + demographic payloads',
        'Post-CRQC: Decrypt XML/JSON payloads containing Aadhaar data',
        'Build synthetic identity database: name, DOB, address, photo, fingerprint hash',
        'Open fraudulent accounts across banks using synthetic identities',
        'Enable money laundering, terror financing at industrial scale',
      ],
      impact: 'Existential threat to India\'s digital identity infrastructure. Enables industrial-scale synthetic identity fraud, money laundering, and national security breach.',
    },
  ];

  return (
    <div style={{ ...card, marginBottom: '1.5rem' }}>
      <div style={sectionLabel}>
        <Target size={14} style={{ color: T.red }} /> REAL-WORLD ATTACK SCENARIOS — PNB SPECIFIC
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {scenarios.map((s) => {
          const expanded = expandedScenario === s.id;
          return (
            <div key={s.id} style={{
              borderRadius: '12px', overflow: 'hidden',
              border: `1px solid ${expanded ? s.color + '44' : T.surfaceBorder}`,
              background: expanded ? `linear-gradient(135deg, ${s.color}08, transparent)` : 'rgba(255,255,255,0.02)',
              transition: 'all 0.3s',
            }}>
              {/* Header */}
              <button onClick={() => setExpandedScenario(expanded ? null : s.id)} style={{
                width: '100%', border: 'none', cursor: 'pointer', padding: '1rem 1.25rem',
                background: 'transparent', display: 'flex', alignItems: 'center', gap: '1rem',
                textAlign: 'left',
              }}>
                <div style={{
                  width: '40px', height: '40px', borderRadius: '10px',
                  background: `${s.color}15`, border: `1px solid ${s.color}33`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: s.color, flexShrink: 0,
                }}>
                  {s.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: T.text }}>
                    Scenario {s.id}: {s.title}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: T.muted }}>{s.subtitle}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{
                    fontSize: '0.6rem', fontFamily: T.mono, fontWeight: 700,
                    padding: '3px 8px', borderRadius: '4px',
                    background: s.severity === 'CRITICAL' ? T.redGlow : 'rgba(245,158,11,0.15)',
                    color: s.severity === 'CRITICAL' ? T.red : T.orange,
                  }}>
                    {s.severity}
                  </span>
                  <span style={{
                    fontSize: '0.65rem', fontFamily: T.mono, color: T.muted,
                    transform: expanded ? 'rotate(180deg)' : 'rotate(0)',
                    transition: 'transform 0.2s', display: 'inline-block',
                  }}>▼</span>
                </div>
              </button>

              {/* Expanded content */}
              {expanded && (
                <div style={{ padding: '0 1.25rem 1.25rem' }}>
                  <div style={{ fontSize: '0.75rem', color: T.muted, lineHeight: 1.7, marginBottom: '1rem' }}>
                    {s.description}
                  </div>

                  {/* Attack chain */}
                  <div style={{ fontSize: '0.65rem', fontFamily: T.mono, color: T.dim, textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                    Attack Kill Chain:
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '1rem' }}>
                    {s.attackChain.map((step, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
                        padding: '0.4rem 0.6rem', borderRadius: '6px',
                        background: 'rgba(255,255,255,0.02)',
                      }}>
                        <span style={{
                          fontSize: '0.6rem', fontFamily: T.mono, color: s.color,
                          fontWeight: 700, minWidth: '16px',
                        }}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: T.text, lineHeight: 1.5 }}>{step}</span>
                      </div>
                    ))}
                  </div>

                  {/* Impact metrics */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem',
                  }}>
                    <div style={{
                      padding: '0.75rem', borderRadius: '8px',
                      background: `${s.color}08`, border: `1px solid ${s.color}22`,
                    }}>
                      <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.25rem' }}>AFFECTED</div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: s.color }}>{s.affectedPopulation}</div>
                    </div>
                    <div style={{
                      padding: '0.75rem', borderRadius: '8px',
                      background: `${s.color}08`, border: `1px solid ${s.color}22`,
                      gridColumn: 'span 2',
                    }}>
                      <div style={{ fontSize: '0.6rem', fontFamily: T.mono, color: T.muted, marginBottom: '0.25rem' }}>REGULATORY CONSEQUENCE</div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: s.color }}>{s.regulatoryConsequence}</div>
                    </div>
                  </div>

                  {/* Impact summary */}
                  <div style={{
                    marginTop: '0.75rem', padding: '0.75rem', borderRadius: '8px',
                    background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)',
                  }}>
                    <div style={{ fontSize: '0.72rem', color: T.text, lineHeight: 1.6 }}>
                      <strong style={{ color: T.red }}>Impact Assessment:</strong> {s.impact}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ── Main Export ───────────────────────────────────────────────────────────────
export default function HNDLSimulator({ scanData }) {
  const [activeTab, setActiveTab] = useState('attack');

  const data = scanData || {};
  const domain = data.domain || 'pnb.co.in';
  const hndlStatus = data.hndlStatus || 'OPEN';

  const tabs = [
    { key: 'attack', label: 'HNDL Attack', icon: <Skull size={13} /> },
    { key: 'risk', label: 'Data at Risk', icon: <AlertTriangle size={13} /> },
    { key: 'mosca', label: "Mosca's Inequality", icon: <Clock size={13} /> },
    { key: 'cost', label: 'Cost of Inaction', icon: <DollarSign size={13} /> },
    { key: 'scenarios', label: 'Attack Scenarios', icon: <Target size={13} /> },
  ];

  return (
    <div>
      {/* Section header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        marginBottom: '1.25rem',
      }}>
        <div style={{
          width: '36px', height: '36px', borderRadius: '10px',
          background: T.redGlow, border: '1px solid rgba(220,38,38,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Skull size={18} style={{ color: T.red }} />
        </div>
        <div>
          <div style={{
            fontSize: '0.7rem', fontFamily: T.mono, fontWeight: 700,
            color: T.red, letterSpacing: '0.08em', textTransform: 'uppercase',
          }}>
            HARVEST NOW, DECRYPT LATER — THREAT SIMULATOR
          </div>
          <div style={{ fontSize: '0.72rem', color: T.muted, marginTop: '1px' }}>
            Simulating quantum-era attacks on {domain}
          </div>
        </div>
        <div style={{
          marginLeft: 'auto', fontSize: '0.6rem', fontFamily: T.mono, fontWeight: 700,
          padding: '4px 10px', borderRadius: '6px',
          background: hndlStatus === 'OPEN' ? T.redGlow : 'rgba(34,197,94,0.15)',
          color: hndlStatus === 'OPEN' ? T.red : T.green,
          border: `1px solid ${hndlStatus === 'OPEN' ? 'rgba(220,38,38,0.3)' : 'rgba(34,197,94,0.3)'}`,
        }}>
          THREAT LEVEL: {hndlStatus === 'OPEN' ? 'CRITICAL' : 'MODERATE'}
        </div>
      </div>

      {/* Tab navigation */}
      <div style={{
        display: 'flex', gap: '2px', marginBottom: '1.25rem',
        background: 'rgba(255,255,255,0.02)', borderRadius: '10px',
        padding: '3px', border: `1px solid ${T.surfaceBorder}`,
        overflowX: 'auto',
      }}>
        {tabs.map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: '0.35rem', padding: '0.55rem 0.5rem', borderRadius: '8px',
            fontSize: '0.68rem', fontFamily: T.mono, fontWeight: 600,
            border: 'none', cursor: 'pointer', transition: 'all 0.2s',
            whiteSpace: 'nowrap', minWidth: 0,
            background: activeTab === tab.key ? 'rgba(220,38,38,0.1)' : 'transparent',
            color: activeTab === tab.key ? T.red : T.muted,
            borderBottom: activeTab === tab.key ? `2px solid ${T.red}` : '2px solid transparent',
          }}>
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'attack' && <AttackVisualization domain={domain} hndlStatus={hndlStatus} />}
      {activeTab === 'risk' && <DataAtRiskCalculator scanData={data} />}
      {activeTab === 'mosca' && <MoscaVisualizer scanData={data} />}
      {activeTab === 'cost' && <CostCalculator scanData={data} />}
      {activeTab === 'scenarios' && <AttackScenarios scanData={data} />}
    </div>
  );
}
