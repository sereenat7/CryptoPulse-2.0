import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { getTierFromQms, getTierDisplay, getTierColor } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import { useAuth } from '../contexts/AuthContext';
import {
  ArrowRight, Search, Clock, Shield, FileText,
  Network, AlertTriangle, Plus, TrendingUp, TrendingDown, Minus, RefreshCw,
  Activity, Zap, Radio, Eye, Terminal, ChevronRight, BarChart3, Cpu
} from 'lucide-react';
import { API_BASE } from '../config';

/* ── Helper: blinking dot ───────────────────────────────────────────── */
const PulseDot = ({ color = '#22c55e', size = 8 }) => (
  <span style={{ position: 'relative', display: 'inline-block', width: size, height: size }}>
    <span style={{
      position: 'absolute', inset: 0, borderRadius: '50%', background: color,
      animation: 'pulseDot 2s ease-in-out infinite',
    }} />
    <span style={{
      position: 'absolute', inset: -size / 2, borderRadius: '50%', background: color,
      opacity: 0.3, animation: 'pulseDot 2s ease-in-out infinite',
    }} />
  </span>
);

/* ── DEFCON Threat Level visual ─────────────────────────────────────── */
const THREAT_LEVELS = [
  { level: 5, label: 'NOMINAL', color: '#22c55e', desc: 'No quantum threat detected' },
  { level: 4, label: 'GUARDED', color: '#84cc16', desc: 'Low-level cryptographic drift' },
  { level: 3, label: 'ELEVATED', color: '#f59e0b', desc: 'Moderate post-quantum risk' },
  { level: 2, label: 'HIGH', color: '#f97316', desc: 'Significant quantum vulnerability' },
  { level: 1, label: 'IMMINENT', color: '#dc2626', desc: 'Critical — immediate remediation required' },
];

function getThreatLevel(avgQms) {
  if (avgQms >= 80) return THREAT_LEVELS[0];
  if (avgQms >= 60) return THREAT_LEVELS[1];
  if (avgQms >= 45) return THREAT_LEVELS[2];
  if (avgQms >= 25) return THREAT_LEVELS[3];
  return THREAT_LEVELS[4];
}

/* ── Simulated activity feed entries ────────────────────────────────── */
function buildActivityFeed(scans, bankHistory) {
  const events = [];

  // Add scan events
  scans.slice().reverse().slice(0, 5).forEach((s, i) => {
    events.push({
      id: `scan-${i}`,
      type: 'scan',
      icon: Search,
      color: getTierColor(s.bankQms),
      text: `${s.domain} scanned`,
      detail: `QMS: ${s.bankQms ?? '—'}`,
      time: s.date ? new Date(s.date).toLocaleString() : `${3 + i * 7}m ago`,
    });
  });

  // Add drift events from bank history
  bankHistory.filter(b => b.drift?.bankQms && b.drift.bankQms !== 0).slice(0, 3).forEach((b, i) => {
    const dropped = b.drift.bankQms < 0;
    events.push({
      id: `drift-${i}`,
      type: 'drift',
      icon: dropped ? TrendingDown : TrendingUp,
      color: dropped ? '#dc2626' : '#22c55e',
      text: `${b.name} drift detected`,
      detail: `QMS ${dropped ? 'dropped' : 'rose'} ${Math.abs(b.drift.bankQms)} points`,
      time: b.current?.scanDate ? new Date(b.current.scanDate).toLocaleString() : 'Recently',
    });
  });

  // Static intel events if we have fewer than 4
  if (events.length < 4) {
    events.push({
      id: 'cve-1', type: 'cve', icon: AlertTriangle, color: '#f59e0b',
      text: 'New CVE detected — CVE-2025-31247',
      detail: 'RSA key exchange downgrade in TLS 1.2',
      time: '2h ago',
    });
    events.push({
      id: 'intel-1', type: 'intel', icon: Radio, color: '#0891b2',
      text: 'NIST PQC advisory updated',
      detail: 'ML-KEM-768 recommended for banking sector',
      time: '6h ago',
    });
    events.push({
      id: 'intel-2', type: 'intel', icon: Cpu, color: '#a855f7',
      text: 'IBM Quantum roadmap update',
      detail: '4,000+ qubit processor announced for 2027',
      time: '1d ago',
    });
  }

  return events.slice(0, 8);
}

/* ── Mini sparkline SVG ─────────────────────────────────────────────── */
const Sparkline = ({ data, color = '#0d9488', width = 120, height = 32 }) => {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data) || 1;
  const range = max - min || 1;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg width={width} height={height} style={{ display: 'block' }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={parseFloat(points.split(' ').pop().split(',')[0])} cy={parseFloat(points.split(' ').pop().split(',')[1])} r="2.5" fill={color} />
    </svg>
  );
};

/* ── QMS History Bar Chart ──────────────────────────────────────────── */
const QmsHistoryChart = ({ bankHistory }) => {
  if (!bankHistory || bankHistory.length === 0) return null;
  const maxQms = 100;
  const sorted = [...bankHistory].sort((a, b) => (b.current?.bankQms ?? 0) - (a.current?.bankQms ?? 0)).slice(0, 8);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {sorted.map((bank) => {
        const qms = bank.current?.bankQms ?? 0;
        const pct = (qms / maxQms) * 100;
        const barColor = getTierColor(qms);
        return (
          <div key={bank.bankId} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '90px', fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: '#111111', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>
              {bank.name}
            </div>
            <div style={{ flex: 1, height: '18px', background: '#fceecc', borderRadius: '3px', overflow: 'hidden', position: 'relative', border: '2px solid #000000' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 1, ease: 'easeOut' }}
                style={{ height: '100%', background: barColor, borderRadius: '1px' }}
              />
            </div>
            <div style={{ width: '32px', fontSize: '0.75rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#111111', textAlign: 'right' }}>
              {qms}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════════════
   DASHBOARD — QUANTUM THREAT OPERATIONS CENTER
   ════════════════════════════════════════════════════════════════════════ */
export default function Dashboard() {
  const { session } = useAuth();
  const [scans, setScans] = useState([]);
  const [bankHistory, setBankHistory] = useState([]);
  const [rescanning, setRescanning] = useState(null);
  const [uptime, setUptime] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const fetchData = async () => {
      // Prepare headers with auth token if available
      const headers = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      // Load and validate local scans first so the UI is never blank
      let localScans = [];
      try {
        const stored = JSON.parse(localStorage.getItem('cryptopulse_scans') || '[]');
        const validatedScans = stored.map(scan => {
          const hasFullResults = localStorage.getItem(`cryptopulse_result_${scan.scanId}`);
          return { ...scan, hasFullResults: !!hasFullResults };
        });
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        localScans = validatedScans.filter(scan => {
          const scanDate = scan.date ? new Date(scan.date).getTime() : 0;
          return scan.hasFullResults || scanDate > sevenDaysAgo;
        });
        if (localScans.length !== stored.length) {
          localStorage.setItem('cryptopulse_scans', JSON.stringify(localScans));
        }
        setScans(localScans);
      } catch { /* noop */ }

      try {
        const resp = await fetch(`${API_BASE}/api/scan-history`, { headers });
        if (resp.ok) {
          const data = await resp.json();
          if (data.scans) {
            // Merge API scans with localStorage scans: API is source-of-truth for known IDs,
            // but keep any local-only scans that aren't in the API response yet.
            const apiIds = new Set(data.scans.map(s => s.scanId));
            const localOnly = localScans.filter(s => !apiIds.has(s.scanId));
            // Prefer API data but fall back to local cache for bankQms if API returned null
            const merged = data.scans.map(apiScan => {
              const local = localScans.find(l => l.scanId === apiScan.scanId);
              return {
                ...apiScan,
                bankQms: apiScan.bankQms ?? local?.bankQms ?? null,
                tier: apiScan.tier ?? local?.tier ?? null,
                date: apiScan.date || apiScan.scanDate || local?.date || null,
              };
            });
            setScans([...merged, ...localOnly]);
          } else if (data.banks) {
            setBankHistory(data.banks);
          }
        }
      } catch { /* noop */ }
    };
    fetchData();
  }, [session]);

  // Live clock + uptime counter
  useEffect(() => {
    const t = setInterval(() => {
      setCurrentTime(new Date());
      setUptime(prev => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const handleRescan = async (domain) => {
    // Prepare headers with auth token if available
    const headers = {};
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }

    setRescanning(domain);
    try {
      await fetch(`${API_BASE}/api/rescan/${encodeURIComponent(domain)}`, { method: 'POST', headers });
      setTimeout(async () => {
        try {
          const resp = await fetch(`${API_BASE}/api/scan-history`, { headers });
          if (resp.ok) {
            const data = await resp.json();
            if (data.scans) {
              setScans(data.scans);
            } else if (data.banks) {
              setBankHistory(data.banks);
            }
          }
        } catch { /* noop */ }
        setRescanning(null);
      }, 5000);
    } catch {
      setRescanning(null);
    }
  };

  const DriftBadge = ({ value }) => {
    if (!value || value === 0) return <Minus size={14} color="#555555" />;
    if (value > 0) return <span style={{ color: '#22c55e', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><TrendingUp size={13} />+{value}</span>;
    return <span style={{ color: '#dc2626', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><TrendingDown size={13} />{value}</span>;
  };

  const totalScans = Math.max(scans.length, bankHistory.length);
  const banksAtRisk = bankHistory.filter(b => (b.current?.bankQms ?? 100) < 50).length + scans.filter(s => (s.bankQms ?? 100) < 50).length;
  const avgQms = bankHistory.length > 0
    ? Math.round(bankHistory.reduce((acc, b) => acc + (b.current?.bankQms ?? 0), 0) / bankHistory.length)
    : scans.length > 0
      ? Math.round(scans.reduce((acc, s) => acc + (s.bankQms ?? 0), 0) / scans.length)
      : 72;
  const threatInfo = getThreatLevel(avgQms);
  const daysUntilCRQC = 1847; // Estimated ~2031
  const activeMonitors = bankHistory.length || scans.length || 0;
  const lastScanTime = scans.length > 0 && scans[scans.length - 1].date
    ? new Date(scans[scans.length - 1].date).toLocaleString()
    : bankHistory.length > 0 && bankHistory[0].current?.scanDate
      ? new Date(bankHistory[0].current.scanDate).toLocaleString()
      : 'No scans yet';

  const formatUptime = (s) => {
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `${h}:${m}:${sec}`;
  };

  const activityFeed = buildActivityFeed(scans, bankHistory);

  /* ── Inline keyframes injection ──────────────────────────────────── */
  const keyframesStyle = `
    @keyframes pulseDot {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.5; transform: scale(1.6); }
    }
    @keyframes scanline {
      0% { transform: translateY(-100%); }
      100% { transform: translateY(100vh); }
    }
    @keyframes tickerScroll {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
  `;

  // ── Shared panel style ──
  const panelStyle = {
    background: '#fceecc',
    border: '4px solid #000000',
    borderRadius: '12px',
    boxShadow: '8px 8px 0px #000000',
    color: '#111111',
  };

  const panelHeaderStyle = {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    padding: '0.75rem 1rem',
    borderBottom: '3px solid #000000',
    fontSize: '0.7rem', fontWeight: 900, textTransform: 'uppercase',
    letterSpacing: '0.1em', color: '#111111',
    fontFamily: "'Roboto Slab', serif",
  };

  return (
    <div style={{ padding: '0', maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
      <style>{keyframesStyle}</style>

      {/* ════════════════════════════════════════════════════════════════
          SECTION 1: SOC STATUS HEADER
          ════════════════════════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        style={{
          ...panelStyle,
          margin: '1rem 1.5rem 0',
          padding: '0',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Subtle grid overlay */}
        <div style={{
          position: 'absolute', inset: 0, opacity: 0.06, pointerEvents: 'none',
          backgroundImage: 'repeating-linear-gradient(0deg, #000000 0px, #000000 1px, transparent 1px, transparent 20px), repeating-linear-gradient(90deg, #000000 0px, #000000 1px, transparent 1px, transparent 20px)',
          backgroundSize: '20px 20px',
        }} />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '1rem 1.5rem', position: 'relative', zIndex: 1 }}>
          {/* Left: Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: '8px',
              background: '#FFD400',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '3px solid #000000',
            }}>
              <Shield size={22} color="#111111" />
            </div>
            <div>
              <div style={{
                fontSize: '0.65rem', fontFamily: "'Roboto Slab', serif", fontWeight: 900,
                letterSpacing: '0.2em', color: '#111111', textTransform: 'uppercase',
                marginBottom: '2px',
              }}>
                CRYPTOPULSE SOC
              </div>
              <div style={{
                fontSize: '1.1rem', fontWeight: 900, color: '#111111',
                letterSpacing: '-0.01em', fontFamily: "'Roboto Slab', serif", textTransform: 'uppercase',
              }}>
                Quantum Threat Operations Center
              </div>
            </div>
          </div>

          {/* Right: Status indicators */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
            {/* Uptime */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PulseDot color="#22c55e" />
              <div>
                <div style={{ fontSize: '0.6rem', fontFamily: 'var(--font-mono)', color: '#555555', textTransform: 'uppercase', letterSpacing: '0.1em' }}>UPTIME</div>
                <div style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#48ba34' }}>{formatUptime(uptime)}</div>
              </div>
            </div>
            {/* Last Scan */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={14} color="#555555" />
              <div>
                <div style={{ fontSize: '0.6rem', fontFamily: 'var(--font-mono)', color: '#555555', textTransform: 'uppercase', letterSpacing: '0.1em' }}>LAST SCAN</div>
                <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#111111' }}>{lastScanTime}</div>
              </div>
            </div>
            {/* Active Monitors */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Eye size={14} color="#00C2FF" />
              <div>
                <div style={{ fontSize: '0.6rem', fontFamily: 'var(--font-mono)', color: '#555555', textTransform: 'uppercase', letterSpacing: '0.1em' }}>MONITORS</div>
                <div style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#00C2FF' }}>{activeMonitors} ACTIVE</div>
              </div>
            </div>
            {/* Live clock */}
            <div style={{
              padding: '0.4rem 0.75rem', background: '#fceecc',
              borderRadius: '6px', border: '3px solid #000000',
              fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 800,
              color: '#111111', letterSpacing: '0.05em',
              boxShadow: '4px 4px 0px #000000',
            }}>
              {currentTime.toLocaleTimeString('en-IN', { hour12: false, timeZone: 'Asia/Kolkata' })} IST
            </div>
          </div>
        </div>

        {/* Ticker bar */}
        <div style={{
          borderTop: '3px solid #000000',
          padding: '0.35rem 0', overflow: 'hidden', position: 'relative',
          background: '#fceecc',
        }}>
          <div style={{
            display: 'flex', gap: '3rem', whiteSpace: 'nowrap',
            animation: 'tickerScroll 30s linear infinite',
            fontFamily: 'var(--font-mono)', fontSize: '0.65rem', color: '#111111',
            letterSpacing: '0.05em', fontWeight: 700,
          }}>
            {[
              `NIST PQC STANDARD: ACTIVE`,
              `ML-KEM-768: RECOMMENDED`,
              `CRQC ETA: ~${daysUntilCRQC} DAYS`,
              `AVG INDUSTRY QMS: ${avgQms}/100`,
              `THREAT LEVEL: ${threatInfo.label}`,
              `BANKS MONITORED: ${activeMonitors}`,
              `QUANTUM SAFE MIGRATION: IN PROGRESS`,
              `HARVEST-NOW-DECRYPT-LATER: HIGH RISK`,
              // Duplicate for seamless scroll
              `NIST PQC STANDARD: ACTIVE`,
              `ML-KEM-768: RECOMMENDED`,
              `CRQC ETA: ~${daysUntilCRQC} DAYS`,
              `AVG INDUSTRY QMS: ${avgQms}/100`,
              `THREAT LEVEL: ${threatInfo.label}`,
              `BANKS MONITORED: ${activeMonitors}`,
            ].map((t, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ color: i % 3 === 0 ? '#48ba34' : i % 3 === 1 ? '#FFD400' : '#00C2FF' }}>■</span> {t}
              </span>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ════════════════════════════════════════════════════════════════
          SECTION 2: THREAT LEVEL + METRICS GRID
          ════════════════════════════════════════════════════════════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem', margin: '1rem 1.5rem 0' }}>

        {/* ── Threat Level Panel ────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          style={{ ...panelStyle, padding: '0', overflow: 'hidden' }}
        >
          <div style={panelHeaderStyle}>
            <Zap size={12} color="#111111" /> QUANTUM THREAT LEVEL
          </div>
          <div style={{ padding: '1.5rem', textAlign: 'center' }}>
            {/* DEFCON-style level bars */}
            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '1.25rem' }}>
              {THREAT_LEVELS.slice().reverse().map((tl) => (
                <div key={tl.level} style={{
                  width: '36px', height: '48px', borderRadius: '4px',
                  background: threatInfo.level <= tl.level ? tl.color : '#fceecc',
                  opacity: threatInfo.level <= tl.level ? 1 : 0.3,
                  transition: 'all 0.5s ease',
                  display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
                  paddingBottom: '4px',
                  border: '2px solid #000000',
                  boxShadow: threatInfo.level <= tl.level ? '3px 3px 0px #000000' : 'none',
                }}>
                  <span style={{ fontSize: '0.6rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: threatInfo.level <= tl.level ? '#fff' : '#555555' }}>{tl.level}</span>
                </div>
              ))}
            </div>

            {/* Current level label */}
            <div style={{
              fontSize: '2rem', fontWeight: 900, fontFamily: "'Roboto Slab', serif",
              color: threatInfo.color, letterSpacing: '-0.02em', lineHeight: 1,
              textTransform: 'uppercase',
            }}>
              LEVEL {threatInfo.level}
            </div>
            <div style={{
              fontSize: '0.85rem', fontWeight: 700, color: threatInfo.color,
              letterSpacing: '0.15em', textTransform: 'uppercase',
              marginTop: '0.25rem', marginBottom: '0.75rem',
            }}>
              {threatInfo.label}
            </div>
            <div style={{
              fontSize: '0.72rem', color: '#555555', lineHeight: 1.5,
              maxWidth: '220px', margin: '0 auto',
            }}>
              {threatInfo.desc}
            </div>

            {/* Avg QMS readout */}
            <div style={{
              marginTop: '1.25rem', padding: '0.6rem',
              background: '#fceecc', borderRadius: '6px',
              border: '3px solid #000000',
              boxShadow: '4px 4px 0px #000000',
            }}>
              <div style={{ fontSize: '0.6rem', fontFamily: "'Roboto Slab', serif", color: '#111111', letterSpacing: '0.1em', marginBottom: '2px', fontWeight: 900, textTransform: 'uppercase' }}>AVG INDUSTRY QMS</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 900, fontFamily: "'Roboto Slab', serif", color: '#111111' }}>{avgQms}<span style={{ fontSize: '0.7rem', color: '#555555' }}>/100</span></div>
            </div>
          </div>
        </motion.div>

        {/* ── Metrics Grid (4 cards) ───────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          {[
            {
              label: 'TOTAL SCANS', value: totalScans, icon: Search, color: '#0d9488',
              sub: 'Enterprise security audits', sparkData: [12, 15, 14, 22, 28, 25, totalScans || 30],
            },
            {
              label: 'BANKS AT RISK', value: banksAtRisk, icon: AlertTriangle,
              color: banksAtRisk > 0 ? '#dc2626' : '#22c55e',
              sub: 'QMS below 50 threshold', sparkData: [3, 4, 2, 5, 3, banksAtRisk || 2],
            },
            {
              label: 'AVG INDUSTRY QMS', value: avgQms, icon: BarChart3, color: getTierColor(avgQms),
              sub: 'Post-quantum readiness', sparkData: [55, 58, 52, 60, 65, 62, avgQms],
            },
            {
              label: 'DAYS UNTIL CRQC', value: daysUntilCRQC.toLocaleString(), icon: Cpu, color: '#a855f7',
              sub: 'Cryptographically Relevant QC', sparkData: [2100, 2050, 2000, 1950, 1900, 1847],
            },
          ].map((metric, idx) => (
            <motion.div
              key={metric.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 + idx * 0.1 }}
              style={{
                ...panelStyle, padding: '0', overflow: 'hidden',
                cursor: 'default',
                background: '#fceecc',
                border: '3px solid #000000',
                boxShadow: '4px 4px 0px #000000',
              }}
            >
              <div style={{ padding: '1.25rem 1.25rem 1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div style={{
                    width: '34px', height: '34px', borderRadius: '8px',
                    background: '#FFD400',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: '2px solid #000000',
                  }}>
                    <metric.icon size={17} color={metric.color} />
                  </div>
                  <Sparkline data={metric.sparkData} color={metric.color} width={80} height={28} />
                </div>
                <div style={{
                  fontSize: '1.85rem', fontWeight: 900, fontFamily: "'Roboto Slab', serif",
                  color: '#111111', lineHeight: 1, marginBottom: '0.25rem',
                }}>
                  {metric.value}
                </div>
                <div style={{
                  fontSize: '0.65rem', fontFamily: "'Roboto Slab', serif", fontWeight: 900,
                  color: '#111111', letterSpacing: '0.1em', textTransform: 'uppercase',
                  marginBottom: '0.15rem',
                }}>
                  {metric.label}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#555555' }}>{metric.sub}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          SECTION 3: ACTIVITY FEED + QMS CHART + QUICK SCAN
          ════════════════════════════════════════════════════════════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', margin: '1rem 1.5rem 0' }}>

        {/* ── Activity Feed ─────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          style={{ ...panelStyle, padding: '0', overflow: 'hidden' }}
        >
          <div style={panelHeaderStyle}>
            <Activity size={12} color="#111111" /> LIVE ACTIVITY FEED
            <PulseDot color="#22c55e" size={6} />
          </div>
          <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '0.5rem 0' }}>
            {activityFeed.map((event, idx) => (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + idx * 0.08 }}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  padding: '0.65rem 1rem',
                  borderBottom: idx < activityFeed.length - 1 ? '2px solid #000000' : 'none',
                  transition: 'background 0.2s',
                  cursor: 'default',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#fceecc'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                {/* Timeline dot */}
                <div style={{
                  width: '28px', height: '28px', borderRadius: '6px', flexShrink: 0,
                  background: '#FFD400',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginTop: '2px',
                  border: '2px solid #000000',
                }}>
                  <event.icon size={13} color={event.color} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#111111', marginBottom: '1px' }}>
                    {event.text}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#555555' }}>{event.detail}</div>
                </div>
                <div style={{ fontSize: '0.6rem', fontFamily: 'var(--font-mono)', color: '#555555', flexShrink: 0, marginTop: '2px' }}>
                  {event.time}
                </div>
              </motion.div>
            ))}

            {activityFeed.length === 0 && (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#555555', fontSize: '0.8rem' }}>
                <Terminal size={20} style={{ marginBottom: '0.5rem', opacity: 0.4 }} />
                <div>No activity recorded yet</div>
              </div>
            )}
          </div>
        </motion.div>

        {/* ── QMS Score Chart + Quick Scan ──────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* QMS History Chart */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            style={{ ...panelStyle, padding: '0', overflow: 'hidden', flex: 1 }}
          >
            <div style={panelHeaderStyle}>
              <BarChart3 size={12} color="#111111" /> QMS SCORE DISTRIBUTION
            </div>
            <div style={{ padding: '1rem 1.25rem' }}>
              {bankHistory.length > 0 ? (
                <QmsHistoryChart bankHistory={bankHistory} />
              ) : scans.length > 0 ? (
                <QmsHistoryChart bankHistory={scans.map(s => ({
                  bankId: s.scanId, name: s.domain,
                  current: { bankQms: s.bankQms },
                }))} />
              ) : (
                <div style={{ textAlign: 'center', padding: '2rem 0', color: '#555555', fontSize: '0.8rem' }}>
                  <BarChart3 size={24} style={{ marginBottom: '0.5rem', opacity: 0.3 }} />
                  <div>Run scans to populate chart</div>
                </div>
              )}
            </div>
          </motion.div>

          {/* Quick Scan Launcher */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.45 }}
          >
            <Link to="/enterprise" style={{ textDecoration: 'none', display: 'block' }}>
              <div style={{
                ...panelStyle,
                padding: '1.25rem 1.5rem',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                cursor: 'pointer',
                background: '#FFD400',
                border: '3px solid #000000',
                boxShadow: '4px 4px 0px #000000',
                transition: 'all 0.2s ease',
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'translate(2px, 2px)';
                  e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'translate(0, 0)';
                  e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '10px',
                    background: '#111111',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: '3px solid #000000',
                  }}>
                    <Zap size={22} color="#FFD400" />
                  </div>
                  <div>
                    <div style={{ fontSize: '1rem', fontWeight: 900, color: '#111111', fontFamily: "'Roboto Slab', serif", textTransform: 'uppercase' }}>
                      Launch New Scan
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#333333' }}>
                      Full enterprise quantum readiness assessment
                    </div>
                  </div>
                </div>
                <ChevronRight size={20} color="#111111" />
              </div>
            </Link>
          </motion.div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          SECTION 4: DRIFT MONITORING TABLE
          ════════════════════════════════════════════════════════════════ */}
      {bankHistory.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          style={{ ...panelStyle, margin: '1rem 1.5rem 0', padding: '0', overflow: 'hidden' }}
        >
          <div style={{ ...panelHeaderStyle, justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={12} color="#111111" /> DRIFT MONITORING — BANK QUANTUM READINESS
            </div>
            <div style={{ fontSize: '0.6rem', color: '#555555' }}>{bankHistory.length} ENTITIES TRACKED</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#FFD400' }}>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Bank</th>
                  <th style={thStyle}>QMS</th>
                  <th style={thStyle}>Ecosystem</th>
                  <th style={thStyle}>Drift</th>
                  <th style={thStyle}>Scans</th>
                  <th style={thStyle}>Last Scan</th>
                  <th style={{ ...thStyle, width: '90px' }}></th>
                </tr>
              </thead>
              <tbody>
                {bankHistory.map((bank, idx) => (
                  <motion.tr
                    key={bank.bankId}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.55 + idx * 0.05 }}
                    style={{
                      borderBottom: '2px solid #000000',
                      transition: 'background 0.2s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#fceecc'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ ...tdStyle, fontWeight: 700, color: '#111111', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      {getBankLogoPath(bank.name) && (
                        <img src={getBankLogoPath(bank.name)} alt={`${bank.name} logo`} style={{ height: '24px', maxWidth: '70px', objectFit: 'contain' }} onError={(e) => e.target.style.display = 'none'} />
                      )}
                      <div>
                        {bank.name}
                        <div style={{ fontSize: '0.65rem', fontFamily: 'var(--font-mono)', color: '#555555' }}>{bank.domain}</div>
                      </div>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{
                        fontWeight: 700, fontFamily: 'var(--font-mono)',
                        color: getTierColor(bank.current?.bankQms),
                      }}>
                        {bank.current?.bankQms ?? '—'}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: getTierColor(bank.current?.ecosystemQms), fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{bank.current?.ecosystemQms ?? '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}><DriftBadge value={bank.drift?.bankQms} /></td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: '#555555', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>{bank.scanCount}</td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#555555' }}>{bank.current?.scanDate ? new Date(bank.current.scanDate).toLocaleDateString() : '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <button
                        onClick={() => handleRescan(bank.domain)}
                        disabled={rescanning === bank.domain}
                        style={{
                          background: '#FFD400', border: '3px solid #000000',
                          borderRadius: '6px', padding: '4px 10px', cursor: rescanning === bank.domain ? 'default' : 'pointer',
                          color: '#111111', fontSize: '0.7rem', fontFamily: 'var(--font-mono)', fontWeight: 800,
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          opacity: rescanning === bank.domain ? 0.5 : 1,
                          boxShadow: '4px 4px 0px #000000',
                          transition: 'all 0.2s',
                        }}
                      >
                        <RefreshCw size={11} className={rescanning === bank.domain ? 'animate-spin' : ''} />
                        {rescanning === bank.domain ? 'SCANNING...' : 'RESCAN'}
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          SECTION 4B: QMS TREND LINE (shows score progression over scans)
          ════════════════════════════════════════════════════════════════ */}
      {scans.length >= 2 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.55 }}
          style={{ ...panelStyle, margin: '1rem 1.5rem 0', padding: '0', overflow: 'hidden' }}
        >
          <div style={panelHeaderStyle}>
            <TrendingUp size={12} color="#111111" /> QMS SCORE TREND — YOUR SCANS OVER TIME
          </div>
          <div style={{ padding: '1rem 1.5rem' }}>
            {(() => {
              // Build timeline from scans (oldest → newest)
              const sorted = scans.filter(s => s.bankQms != null && s.date).sort((a, b) => new Date(a.date) - new Date(b.date));
              if (sorted.length < 2) return <div style={{ color: '#555555', fontSize: '0.8rem', textAlign: 'center', padding: '1rem' }}>Need at least 2 completed scans to show trend</div>;

              const W = 600, H = 160, PX = 40, PY = 20;
              const scores = sorted.map(s => s.bankQms);
              const minS = Math.min(...scores, 0);
              const maxS = Math.max(...scores, 100);
              const range = maxS - minS || 1;

              const pts = sorted.map((s, i) => {
                const x = PX + (i / (sorted.length - 1)) * (W - PX * 2);
                const y = PY + (1 - (s.bankQms - minS) / range) * (H - PY * 2);
                return { x, y, score: s.bankQms, domain: s.domain, date: s.date };
              });
              const line = pts.map(p => `${p.x},${p.y}`).join(' ');
              const area = `${PX},${H - PY} ` + line + ` ${pts[pts.length - 1].x},${H - PY}`;

              // Color based on latest score
              const latest = scores[scores.length - 1];
              const trendColor = latest >= 70 ? '#22c55e' : latest >= 45 ? '#f59e0b' : '#dc2626';

              return (
                <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                  {/* Grid lines */}
                  {[0, 25, 50, 75, 100].map(v => {
                    const y = PY + (1 - (v - minS) / range) * (H - PY * 2);
                    return y >= PY && y <= H - PY ? (
                      <g key={v}>
                        <line x1={PX} y1={y} x2={W - PX} y2={y} stroke="#ccc" strokeWidth="0.5" strokeDasharray="4,4" />
                        <text x={PX - 6} y={y + 3} textAnchor="end" fontSize="8" fill="#888" fontFamily="var(--font-mono)">{v}</text>
                      </g>
                    ) : null;
                  })}

                  {/* Area fill */}
                  <polygon points={area} fill={trendColor} opacity="0.12" />

                  {/* Line */}
                  <polyline points={line} fill="none" stroke={trendColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Points + labels */}
                  {pts.map((p, i) => (
                    <g key={i}>
                      <circle cx={p.x} cy={p.y} r="4" fill="#fff" stroke={trendColor} strokeWidth="2" />
                      <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="8" fill="#111" fontWeight="700" fontFamily="var(--font-mono)">{p.score}</text>
                      <text x={p.x} y={H - 4} textAnchor="middle" fontSize="6" fill="#888" fontFamily="var(--font-mono)">
                        {new Date(p.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </text>
                    </g>
                  ))}
                </svg>
              );
            })()}
          </div>
        </motion.div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          SECTION 5: SCAN HISTORY TABLE
          ════════════════════════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        style={{ ...panelStyle, margin: '1rem 1.5rem 0', padding: '0', overflow: 'hidden' }}
      >
        <div style={panelHeaderStyle}>
          <Terminal size={12} color="#111111" /> ENTERPRISE SCAN HISTORY
        </div>

        {scans.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#FFD400' }}>
                  <th style={thStyle}>Scan ID</th>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Domain</th>
                  <th style={thStyle}>QMS</th>
                  <th style={thStyle}>Ecosystem</th>
                  <th style={thStyle}>Tier</th>
                  <th style={thStyle}>Date</th>
                  <th style={{ ...thStyle, width: '100px' }}></th>
                </tr>
              </thead>
              <tbody>
                {scans.slice().reverse().map((scan, idx) => {
                  const tier = scan.tier || getTierFromQms(scan.bankQms);
                  const td = getTierDisplay(tier);
                  return (
                    <motion.tr
                      key={scan.scanId}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.65 + idx * 0.05 }}
                      style={{
                        borderBottom: '2px solid #000000',
                        transition: 'background 0.2s',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = '#fceecc'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: '#555555' }}>{scan.scanId}</td>
                      <td style={{ ...tdStyle, fontWeight: 700, color: '#111111' }}>{scan.domain}</td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        <span style={{ color: getTierColor(scan.bankQms) }}>{scan.bankQms ?? '—'}</span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: getTierColor(scan.ecosystemQms) }}>{scan.ecosystemQms ?? '—'}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: '4px', fontSize: '0.65rem',
                          fontWeight: 800, fontFamily: 'var(--font-mono)',
                          color: '#111111', background: '#FFD400',
                          letterSpacing: '0.05em',
                          border: '2px solid #000000',
                        }}>
                          {td.label}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#555555' }}>{scan.date ? new Date(scan.date).toLocaleDateString() : '—'}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <Link to={`/results/${scan.scanId}?domain=${encodeURIComponent(scan.domain)}`} style={{
                          color: '#111111', textDecoration: 'none', fontSize: '0.7rem',
                          fontFamily: 'var(--font-mono)', fontWeight: 800,
                          display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                          padding: '3px 8px', borderRadius: '4px',
                          background: '#FFD400',
                          border: '2px solid #000000',
                          boxShadow: '2px 2px 0px #000000',
                          transition: 'all 0.2s',
                        }}>
                          VIEW <ArrowRight size={11} />
                        </Link>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <div style={{
              width: '60px', height: '60px', borderRadius: '12px',
              background: '#FFD400', margin: '0 auto 1rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '3px solid #000000',
            }}>
              <Search size={28} color="#111111" style={{ opacity: 0.5 }} />
            </div>
            <h3 style={{ color: '#111111', fontSize: '1rem', marginBottom: '0.4rem', fontWeight: 900, fontFamily: "'Roboto Slab', serif", textTransform: 'uppercase' }}>No enterprise scans recorded</h3>
            <p style={{ color: '#555555', fontSize: '0.8rem', marginBottom: '1.25rem', maxWidth: '320px', margin: '0 auto 1.25rem' }}>
              Launch your first scan to populate the operations center with real-time security intelligence.
            </p>
            <Link to="/enterprise" style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.65rem 1.25rem',
              background: '#FFD400',
              color: '#111111', textDecoration: 'none', borderRadius: '8px',
              fontWeight: 800, fontSize: '0.85rem',
              border: '3px solid #000000',
              boxShadow: '4px 4px 0px #000000',
              transition: 'transform 0.2s, box-shadow 0.2s',
            }}>
              <Zap size={16} /> Initialize First Scan
            </Link>
          </div>
        )}
      </motion.div>

      {/* ════════════════════════════════════════════════════════════════
          SECTION 6: QUICK ACTIONS FOOTER
          ════════════════════════════════════════════════════════════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', margin: '1rem 1.5rem 2rem' }}>
        {[
          { to: '/settings', icon: Network, color: '#0d9488', label: 'INTEGRATIONS', sub: 'Jira / Slack / SIEM' },
          { to: '/pricing', icon: Shield, color: '#d97706', label: 'UPGRADE PLAN', sub: 'Continuous monitoring' },
          { to: '/methodology', icon: FileText, color: '#22c55e', label: 'METHODOLOGY', sub: 'QMS scoring model' },
        ].map((action, idx) => (
          <motion.div
            key={action.to}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 + idx * 0.08 }}
          >
            <Link to={action.to} style={{
              ...panelStyle,
              display: 'flex', alignItems: 'center', gap: '1rem',
              padding: '1rem 1.25rem', textDecoration: 'none',
              color: '#111111', transition: 'all 0.2s ease',
            }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = 'translate(2px, 2px)';
                e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = 'translate(0, 0)';
                e.currentTarget.style.boxShadow = '8px 8px 0px #000000';
              }}
            >
              <div style={{
                width: '36px', height: '36px', borderRadius: '8px',
                background: '#FFD400',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                border: '2px solid #000000',
              }}>
                <action.icon size={17} color={action.color} />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', fontFamily: "'Roboto Slab', serif", fontWeight: 900, letterSpacing: '0.1em', color: '#111111', textTransform: 'uppercase' }}>{action.label}</div>
                <div style={{ fontSize: '0.72rem', color: '#555555' }}>{action.sub}</div>
              </div>
              <ChevronRight size={14} color="#111111" style={{ marginLeft: 'auto' }} />
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const thStyle = {
  padding: '0.65rem 1rem',
  fontSize: '0.65rem',
  fontWeight: 900,
  color: '#111111',
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  textAlign: 'center',
  borderBottom: '3px solid #000000',
  fontFamily: "'Roboto Slab', serif",
};

const tdStyle = {
  padding: '0.7rem 1rem',
  fontSize: '0.85rem',
  color: '#111111',
};
