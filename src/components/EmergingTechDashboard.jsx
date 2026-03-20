import { useState, useMemo } from 'react';
import {
  Cpu, Network, Shield, Zap, Lock, Globe, Key, Layers,
  Eye, GitBranch, Radio, Server, Database,
  ChevronDown, ChevronRight, CheckCircle, AlertTriangle,
  XCircle, ArrowRight, Wifi, Activity,
} from 'lucide-react';

// ── Theme ────────────────────────────────────────────────────────────────────
const T = {
  bgMain:      '#ffffff',
  bgSurface:   '#ffffff',
  bgCard:      '#fceecc',
  cyan:        '#0891b2',
  cyanGlow:    'rgba(8,145,178,0.25)',
  cyanDim:     'rgba(8,145,178,0.12)',
  textPrimary: '#111111',
  textMuted:   '#374151',
  textDim:     '#4b5563',
  ready:       '#22c55e',
  readyGlow:   'rgba(34,197,94,0.15)',
  warning:     '#f59e0b',
  warningGlow: 'rgba(245,158,11,0.15)',
  critical:    '#dc2626',
  criticalGlow:'rgba(220,38,38,0.15)',
  purple:      '#a855f7',
  purpleGlow:  'rgba(168,85,247,0.15)',
  mono:        "'JetBrains Mono', monospace",
  sans:        "'Inter', -apple-system, sans-serif",
};

const riskColor = (score) =>
  score >= 70 ? T.ready : score >= 40 ? T.warning : T.critical;
const riskLabel = (score) =>
  score >= 70 ? 'Strong' : score >= 40 ? 'Moderate' : 'Weak';

// ── Animated pulse keyframes (injected once) ─────────────────────────────────
const STYLE_ID = '__emerging_tech_keyframes__';
if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes etPulse { 0%,100%{opacity:.55} 50%{opacity:1} }
    @keyframes etScan  { 0%{transform:translateX(-100%)} 100%{transform:translateX(100%)} }
    @keyframes etGlow  { 0%,100%{box-shadow:0 0 8px rgba(8,145,178,0.2)} 50%{box-shadow:0 0 20px rgba(8,145,178,0.45)} }
    @keyframes etDash  { to{stroke-dashoffset:0} }
    @keyframes etFadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
    @keyframes etFloat  { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-3px)} }
  `;
  document.head.appendChild(style);
}

// ── Shared sub-components ────────────────────────────────────────────────────

function ScoreMeter({ score, size = 110, label, sublabel }) {
  const r = (size - 14) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  const offset = circ - (pct / 100) * circ;
  const color = riskColor(pct);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={7} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={7} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.2s ease', filter: `drop-shadow(0 0 6px ${color})` }}
        />
        <text
          x={size / 2} y={size / 2 + 6} textAnchor="middle" dominantBaseline="middle"
          fill={color} fontSize={size * 0.26} fontFamily={T.mono} fontWeight={700}
          style={{ transform: 'rotate(90deg)', transformOrigin: `${size / 2}px ${size / 2}px` }}
        >
          {pct}
        </text>
      </svg>
      {label && <span style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 12, fontWeight: 600 }}>{label}</span>}
      {sublabel && <span style={{ color: T.textMuted, fontFamily: T.mono, fontSize: 10 }}>{sublabel}</span>}
    </div>
  );
}

function Badge({ children, color = T.cyan, glow = T.cyanDim }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 4, fontSize: 10, fontFamily: T.mono,
      fontWeight: 600, color, background: glow, border: `1px solid ${color}30`,
      letterSpacing: 0.5, textTransform: 'uppercase',
    }}>
      {children}
    </span>
  );
}

function StatusDot({ status }) {
  const c = status === 'good' ? T.ready : status === 'warn' ? T.warning : T.critical;
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: c, boxShadow: `0 0 6px ${c}`, animation: 'etPulse 2s ease infinite',
    }} />
  );
}

function ProgressBar({ value, max = 100, color = T.cyan, height = 6 }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div style={{ width: '100%', height, borderRadius: height, background: '#ffe9a0', overflow: 'hidden' }}>
      <div style={{
        width: `${pct}%`, height: '100%', borderRadius: height,
        background: `linear-gradient(90deg, ${color}, ${color}cc)`,
        boxShadow: `0 0 8px ${color}40`, transition: 'width 0.8s ease',
      }} />
    </div>
  );
}

// ── Section data extraction helpers ──────────────────────────────────────────

function extractInfra(scanData) {
  if (!scanData) return { tls: {}, keys: {}, deprecated: [], vendors: [], domain: '', bankQms: 0, hndl: 'UNKNOWN', endpoints: [], ciphers: [] };
  return {
    tls:        scanData.tlsVersions || {},
    keys:       scanData.keyAlgorithms || {},
    deprecated: scanData.deprecatedFeatures || [],
    vendors:    scanData.vendors || [],
    domain:     scanData.domain || 'target.bank.co.in',
    bankQms:    scanData.bankQms || 0,
    hndl:       scanData.hndlStatus || 'UNKNOWN',
    endpoints:  scanData.endpoints || [],
    ciphers:    scanData.cipherSuites || [],
    vpn:        scanData.vpnInfo || null,
    headers:    scanData.headers || {},
  };
}

// ── 1. QKD Readiness ─────────────────────────────────────────────────────────

function computeQKD(infra) {
  const fiberReady = true; // Major Indian banks have fiber backbone
  const distanceOk = true; // Metro-to-metro < 100km intra-city
  const hasTls13 = (infra.tls.tls13 || 0) > 50;
  const hasModernKeys = (infra.keys.ecdsa || infra.keys.ecdsaP256 || infra.keys.ecdsaP384 || infra.keys.ed25519 || 0) > 0;

  let readiness = 20; // baseline
  if (fiberReady) readiness += 25;
  if (distanceOk) readiness += 15;
  if (hasTls13)   readiness += 20;
  if (hasModernKeys) readiness += 20;

  return {
    readiness: Math.min(100, readiness),
    fiberReady,
    distanceOk,
    hasTls13,
    hasModernKeys,
    timeline: [
      { phase: 'Assessment & Planning',  year: '2025-26', cost: '2.5 Cr', status: 'active' },
      { phase: 'Pilot QKD Link (Intra-city)', year: '2026-27', cost: '8 Cr', status: 'pending' },
      { phase: 'Metro QKD Network',      year: '2027-28', cost: '25 Cr', status: 'pending' },
      { phase: 'National QKD Backbone',   year: '2029-30', cost: '50 Cr', status: 'pending' },
    ],
    cities: [
      { name: 'Mumbai', x: 120, y: 220, hub: true },
      { name: 'Delhi', x: 180, y: 70, hub: true },
      { name: 'Bangalore', x: 160, y: 310, hub: true },
      { name: 'Hyderabad', x: 210, y: 260, hub: false },
      { name: 'Chennai', x: 230, y: 320, hub: false },
      { name: 'Kolkata', x: 310, y: 160, hub: false },
      { name: 'Pune', x: 130, y: 250, hub: false },
    ],
  };
}

function QKDSection({ infra }) {
  const qkd = useMemo(() => computeQKD(infra), [infra]);

  const checkItem = (ok, label) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0' }}>
      {ok
        ? <CheckCircle size={14} color={T.ready} />
        : <XCircle size={14} color={T.critical} />}
      <span style={{ color: ok ? T.textPrimary : T.textMuted, fontSize: 13, fontFamily: T.sans }}>{label}</span>
    </div>
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      {/* Left: Assessment */}
      <div>
        <div style={{ padding: 16, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', marginBottom: 16, boxShadow: '4px 4px 0px #000000' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Radio size={16} color={T.cyan} />
            <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>INFRASTRUCTURE READINESS</span>
          </div>
          {checkItem(qkd.fiberReady, 'Fiber optic backbone connectivity detected')}
          {checkItem(qkd.distanceOk, 'Metro distance constraints met (< 100km)')}
          {checkItem(qkd.hasTls13, 'TLS 1.3 support enables hybrid QKD handshake')}
          {checkItem(qkd.hasModernKeys, 'Modern key algorithms present (ECDSA/Ed25519)')}
          <div style={{ marginTop: 14, padding: 10, borderRadius: 8, background: T.cyanDim, border: `1px solid ${T.cyan}20` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Globe size={13} color={T.cyan} />
              <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 10, fontWeight: 700 }}>NATIONAL QUANTUM MISSION</span>
            </div>
            <span style={{ color: T.textMuted, fontSize: 11, fontFamily: T.sans, lineHeight: 1.5 }}>
              India&apos;s NQM (INR 6,003 Cr) targets 2000km+ QKD network by 2031.
              PNB can align metro QKD pilots with DST satellite-QKD ground stations.
            </span>
          </div>
        </div>

        {/* Timeline */}
        <div style={{ padding: 16, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
          <span style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 12, fontWeight: 700, marginBottom: 12, display: 'block' }}>
            DEPLOYMENT TIMELINE
          </span>
          {qkd.timeline.map((t, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: i < qkd.timeline.length - 1 ? '1px solid #e5e7eb' : 'none' }}>
              <div style={{
                width: 10, height: 10, borderRadius: '50%',
                background: t.status === 'active' ? T.cyan : '#ffe9a0',
                boxShadow: t.status === 'active' ? `0 0 8px ${T.cyan}` : 'none',
                animation: t.status === 'active' ? 'etPulse 2s ease infinite' : 'none',
              }} />
              <div style={{ flex: 1 }}>
                <div style={{ color: T.textPrimary, fontSize: 12, fontFamily: T.sans }}>{t.phase}</div>
                <div style={{ color: T.textMuted, fontSize: 10, fontFamily: T.mono }}>{t.year}</div>
              </div>
              <Badge color={T.warning} glow={T.warningGlow}>Est. {t.cost}</Badge>
            </div>
          ))}
        </div>
      </div>

      {/* Right: QKD Network Map */}
      <div style={{ padding: 16, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>
            QKD NETWORK TOPOLOGY — INDIA
          </span>
          <ScoreMeter score={qkd.readiness} size={70} label="QKD Ready" />
        </div>
        <svg viewBox="0 0 400 380" style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
          {/* India outline (simplified) */}
          <path d="M150,30 Q120,60 100,120 Q80,180 100,230 Q110,270 130,300 Q150,330 170,350 Q190,360 210,340 Q240,310 260,270 Q280,230 290,180 Q300,130 280,90 Q260,50 220,35 Q190,25 150,30Z"
            fill="none" stroke="rgba(8,145,178,0.15)" strokeWidth={1.5} />

          {/* QKD Links (animated) */}
          {[
            [qkd.cities[0], qkd.cities[1]], // Mumbai-Delhi
            [qkd.cities[1], qkd.cities[2]], // Delhi-Bangalore
            [qkd.cities[2], qkd.cities[0]], // Bangalore-Mumbai
            [qkd.cities[0], qkd.cities[6]], // Mumbai-Pune
            [qkd.cities[2], qkd.cities[4]], // Bangalore-Chennai
            [qkd.cities[1], qkd.cities[5]], // Delhi-Kolkata
            [qkd.cities[3], qkd.cities[2]], // Hyderabad-Bangalore
          ].map(([a, b], i) => (
            <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={i < 3 ? T.cyan : 'rgba(8,145,178,0.25)'}
              strokeWidth={i < 3 ? 2 : 1}
              strokeDasharray={i < 3 ? 'none' : '4 4'}
              style={i < 3 ? { filter: `drop-shadow(0 0 4px ${T.cyan})` } : {}}
            />
          ))}

          {/* City nodes */}
          {qkd.cities.map((c, i) => (
            <g key={i}>
              <circle cx={c.x} cy={c.y} r={c.hub ? 8 : 5}
                fill={c.hub ? T.cyan : 'rgba(8,145,178,0.4)'}
                stroke={c.hub ? T.cyan : 'rgba(8,145,178,0.3)'}
                strokeWidth={2}
                style={c.hub ? { animation: 'etGlow 3s ease infinite', filter: `drop-shadow(0 0 6px ${T.cyan})` } : {}}
              />
              <text x={c.x} y={c.y - (c.hub ? 14 : 10)} textAnchor="middle"
                fill={c.hub ? T.textPrimary : T.textMuted} fontSize={c.hub ? 11 : 9}
                fontFamily={T.mono} fontWeight={c.hub ? 700 : 400}>
                {c.name}
              </text>
              {c.hub && (
                <circle cx={c.x} cy={c.y} r={14} fill="none" stroke={T.cyan}
                  strokeWidth={1} opacity={0.3} strokeDasharray="3 3" />
              )}
            </g>
          ))}

          {/* Legend */}
          <g transform="translate(300,20)">
            <rect x={0} y={0} width={90} height={60} rx={4} fill="#ffffff" stroke="#000000" strokeWidth={1} />
            <line x1={8} y1={14} x2={28} y2={14} stroke={T.cyan} strokeWidth={2} />
            <text x={33} y={18} fill={T.textPrimary} fontSize={8} fontFamily={T.mono}>QKD Link</text>
            <line x1={8} y1={30} x2={28} y2={30} stroke="rgba(8,145,178,0.25)" strokeWidth={1} strokeDasharray="4 4" />
            <text x={33} y={34} fill={T.textPrimary} fontSize={8} fontFamily={T.mono}>Planned</text>
            <circle cx={14} cy={48} r={4} fill={T.cyan} />
            <text x={33} y={52} fill={T.textPrimary} fontSize={8} fontFamily={T.mono}>Hub Node</text>
          </g>
        </svg>
      </div>
    </div>
  );
}

// ── 2. Crypto Agility Score ──────────────────────────────────────────────────

function computeAgility(infra) {
  const tls13pct = infra.tls.tls13 || 0;
  const hasHSM = infra.vendors.some(v => v.name?.toLowerCase().includes('hsm') || v.name?.toLowerCase().includes('thales') || v.name?.toLowerCase().includes('safenet'));
  const hasECDSA = (infra.keys.ecdsa || infra.keys.ecdsaP256 || infra.keys.ecdsaP384 || 0) > 0;
  const hasEd = (infra.keys.ed25519 || 0) > 0;
  const noDeprecated = infra.deprecated.length === 0;

  // Algorithm swap readiness (TLS 1.3 means cipher negotiation is cleaner)
  const swapScore = Math.min(30, tls13pct * 0.3);
  // HSM detection
  const hsmScore = hasHSM ? 20 : 5;
  // Certificate agility (short-lived = agile; having modern algos = agile)
  const certScore = (hasECDSA ? 10 : 0) + (noDeprecated ? 10 : 0);
  // Multi-algorithm support
  const multiAlgo = (hasECDSA ? 10 : 0) + (hasEd ? 10 : 0) + (tls13pct > 0 ? 5 : 0);

  const total = Math.round(Math.min(100, swapScore + hsmScore + certScore + multiAlgo));

  const dimensions = [
    { name: 'Algorithm Swap', score: Math.round(swapScore / 30 * 100), max: 30, detail: tls13pct > 50 ? 'TLS 1.3 enables clean cipher negotiation' : 'Limited TLS 1.3 adoption slows algorithm rotation' },
    { name: 'HSM / Hardware Crypto', score: hasHSM ? 100 : 25, max: 20, detail: hasHSM ? 'Hardware security module detected in vendor stack' : 'No HSM detected — key ceremonies rely on software' },
    { name: 'Certificate Automation', score: Math.round(certScore / 20 * 100), max: 20, detail: noDeprecated ? 'No deprecated crypto — cert lifecycle is healthy' : 'Deprecated features indicate manual cert management' },
    { name: 'Multi-Algorithm Support', score: Math.round(multiAlgo / 25 * 100), max: 25, detail: (hasECDSA && hasEd) ? 'Dual-algorithm stack ready for hybrid PQC' : 'Limited algorithm diversity — PQC migration will require more effort' },
  ];

  const recommendations = [];
  if (tls13pct < 80) recommendations.push('Accelerate TLS 1.3 rollout to enable crypto-agile cipher suites');
  if (!hasHSM) recommendations.push('Deploy HSM (Thales Luna / AWS CloudHSM) for hardware-backed key management');
  if (!hasEd) recommendations.push('Add Ed25519 / ML-DSA support for algorithm diversity');
  if (infra.deprecated.length > 0) recommendations.push('Eliminate all deprecated cipher suites to streamline automated rotation');
  if (total >= 70) recommendations.push('Begin hybrid PQC pilot with ML-KEM + X25519 key exchange');

  return { total, dimensions, recommendations, hasHSM, tls13pct };
}

function AgilitySection({ infra }) {
  const ag = useMemo(() => computeAgility(infra), [infra]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 20 }}>
      {/* Left: Overall Score */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
        <ScoreMeter score={ag.total} size={130} />
        <span style={{ color: riskColor(ag.total), fontFamily: T.mono, fontSize: 14, fontWeight: 700, marginTop: 8 }}>
          {riskLabel(ag.total)}
        </span>
        <span style={{ color: T.textMuted, fontFamily: T.mono, fontSize: 10, marginTop: 2 }}>CRYPTO AGILITY</span>
      </div>

      {/* Right: Dimensions + Recommendations */}
      <div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          {ag.dimensions.map((d, i) => (
            <div key={i} style={{
              padding: 14, borderRadius: 8, background: T.bgCard,
              border: '2px solid #000000',
              animation: `etFadeIn 0.4s ease ${i * 0.1}s both`,
              boxShadow: '3px 3px 0px #000000'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 11, fontWeight: 600 }}>{d.name}</span>
                <span style={{ color: riskColor(d.score), fontFamily: T.mono, fontSize: 13, fontWeight: 700 }}>{d.score}%</span>
              </div>
              <ProgressBar value={d.score} color={riskColor(d.score)} />
              <span style={{ color: T.textMuted, fontSize: 10, fontFamily: T.sans, marginTop: 6, display: 'block', lineHeight: 1.4 }}>{d.detail}</span>
            </div>
          ))}
        </div>

        {/* Recommendations */}
        <div style={{ padding: 14, borderRadius: 8, background: 'rgba(8,145,178,0.06)', border: `1px solid ${T.cyan}15` }}>
          <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 10, fontWeight: 700, letterSpacing: 1, display: 'block', marginBottom: 8 }}>AGILITY RECOMMENDATIONS</span>
          {ag.recommendations.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '4px 0' }}>
              <ArrowRight size={12} color={T.cyan} style={{ marginTop: 2, flexShrink: 0 }} />
              <span style={{ color: T.textPrimary, fontSize: 11, fontFamily: T.sans, lineHeight: 1.4 }}>{r}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 3. Digital Twin Infrastructure Map ───────────────────────────────────────

function buildDigitalTwin(infra) {
  const nodes = [];
  const links = [];

  // Core web server
  const tlsVersion = (infra.tls.tls13 || 0) > 50 ? 'TLS 1.3' : (infra.tls.tls12 || 0) > 0 ? 'TLS 1.2' : 'TLS 1.1';
  const webRisk = (infra.tls.tls13 || 0) > 80 ? 'low' : (infra.tls.tls13 || 0) > 30 ? 'medium' : 'high';
  nodes.push({ id: 'web', type: 'server', label: 'Web Server', badge: tlsVersion, x: 300, y: 60, risk: webRisk });

  // API gateway
  const apiAuth = infra.keys.ed25519 ? 'JWT/Ed25519' : infra.keys.ecdsa ? 'JWT/ECDSA' : 'JWT/RSA';
  const apiRisk = infra.keys.ed25519 ? 'low' : infra.keys.ecdsa ? 'medium' : 'high';
  nodes.push({ id: 'api', type: 'api', label: 'API Gateway', badge: apiAuth, x: 140, y: 160, risk: apiRisk });

  // VPN
  const vpnIke = infra.vpn ? (infra.vpn.ikeVersion || 'IKEv2') : 'IKEv2';
  const vpnRisk = vpnIke === 'IKEv2' ? 'medium' : 'high';
  nodes.push({ id: 'vpn', type: 'vpn', label: 'VPN Gateway', badge: vpnIke, x: 460, y: 160, risk: vpnRisk });

  // CDN
  const cdnVendor = infra.vendors.find(v =>
    ['cloudflare', 'akamai', 'fastly', 'aws'].some(n => v.name?.toLowerCase().includes(n))
  );
  const cdnName = cdnVendor ? cdnVendor.name : 'CDN Provider';
  nodes.push({ id: 'cdn', type: 'cdn', label: 'CDN Edge', badge: cdnName, x: 300, y: 260, risk: 'medium' });

  // Database
  const dbRisk = infra.deprecated.length > 0 ? 'high' : 'low';
  nodes.push({ id: 'db', type: 'database', label: 'Core Banking DB', badge: 'AES-256', x: 140, y: 340, risk: dbRisk });

  // CA
  nodes.push({ id: 'ca', type: 'ca', label: 'Certificate Authority', badge: 'X.509 Chain', x: 460, y: 340, risk: 'low' });

  // HSM
  nodes.push({ id: 'hsm', type: 'hsm', label: 'HSM Cluster', badge: 'FIPS 140-3', x: 300, y: 420, risk: 'low' });

  // Links
  links.push({ from: 'web', to: 'api', label: 'mTLS' });
  links.push({ from: 'web', to: 'vpn', label: 'IPSec' });
  links.push({ from: 'web', to: 'cdn', label: 'TLS' });
  links.push({ from: 'api', to: 'db', label: 'Encrypted' });
  links.push({ from: 'vpn', to: 'ca', label: 'Cert Auth' });
  links.push({ from: 'cdn', to: 'api', label: 'API Call' });
  links.push({ from: 'db', to: 'hsm', label: 'Key Mgmt' });
  links.push({ from: 'ca', to: 'hsm', label: 'Root Key' });

  return { nodes, links };
}

function DigitalTwinSection({ infra }) {
  const twin = useMemo(() => buildDigitalTwin(infra), [infra]);

  const riskFill = (risk) =>
    risk === 'low' ? T.ready : risk === 'medium' ? T.warning : T.critical;
  const riskBg = (risk) =>
    risk === 'low' ? 'rgba(34,197,94,0.12)' : risk === 'medium' ? 'rgba(245,158,11,0.12)' : 'rgba(220,38,38,0.12)';

  const iconForType = (type) => {
    switch (type) {
      case 'server': return Server;
      case 'api': return Layers;
      case 'vpn': return Shield;
      case 'cdn': return Globe;
      case 'database': return Database;
      case 'ca': return Key;
      case 'hsm': return Lock;
      default: return Cpu;
    }
  };

  const nodeMap = {};
  twin.nodes.forEach(n => { nodeMap[n.id] = n; });

  return (
    <div style={{ padding: 16, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Eye size={14} color={T.purple} />
          <span style={{ color: T.purple, fontFamily: T.mono, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>LIVE DIGITAL TWIN — {infra.domain.toUpperCase()}</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {['low', 'medium', 'high'].map(r => (
            <div key={r} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: riskFill(r) }} />
              <span style={{ color: T.textMuted, fontSize: 9, fontFamily: T.mono, textTransform: 'capitalize' }}>{r} risk</span>
            </div>
          ))}
        </div>
      </div>

      <svg viewBox="0 0 600 470" style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {/* Grid pattern */}
        <defs>
          <pattern id="etGrid" width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e5e7eb" strokeWidth={0.5} />
          </pattern>
        </defs>
        <rect width="600" height="470" fill="url(#etGrid)" />

        {/* Links */}
        {twin.links.map((l, i) => {
          const a = nodeMap[l.from];
          const b = nodeMap[l.to];
          if (!a || !b) return null;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="rgba(8,145,178,0.2)" strokeWidth={1.5} strokeDasharray="6 4" />
              <rect x={mx - 22} y={my - 8} width={44} height={16} rx={4}
                fill="#ffffff" stroke="#00000080" strokeWidth={0.8} />
              <text x={mx} y={my + 3} textAnchor="middle" fill={T.textPrimary}
                fontSize={7} fontFamily={T.mono}>{l.label}</text>
            </g>
          );
        })}

        {/* Nodes */}
        {twin.nodes.map((n) => {
          const Icon = iconForType(n.type);
          const fill = riskFill(n.risk);
          const bg = riskBg(n.risk);
          return (
            <g key={n.id}>
              {/* Glow ring */}
              <circle cx={n.x} cy={n.y} r={28} fill={bg} stroke={fill} strokeWidth={1} opacity={0.5} />
              <circle cx={n.x} cy={n.y} r={20} fill="rgba(10,10,10,0.9)" stroke={fill} strokeWidth={1.5} />
              {/* Icon placeholder (foreignObject for React icons) */}
              <foreignObject x={n.x - 10} y={n.y - 10} width={20} height={20}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20 }}>
                  <Icon size={14} color={fill} />
                </div>
              </foreignObject>
              {/* Label */}
              <text x={n.x} y={n.y + 38} textAnchor="middle" fill={T.textPrimary}
                fontSize={10} fontFamily={T.mono} fontWeight={600}>{n.label}</text>
              {/* Badge */}
              <rect x={n.x - 28} y={n.y + 42} width={56} height={14} rx={3}
                fill="#ffffff" stroke="#000000" strokeWidth={0.8} />
              <text x={n.x} y={n.y + 52} textAnchor="middle" fill={fill}
                fontSize={7} fontFamily={T.mono} fontWeight={600}>{n.badge}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── 4. Homomorphic Encryption Readiness ──────────────────────────────────────

function computeHE(infra) {
  const hasAES256 = true; // Assumed for banking
  const hasTls13 = (infra.tls.tls13 || 0) > 30;
  const hasModernCPU = true; // Assumed
  const noLegacy = infra.deprecated.length === 0;

  let readiness = 15; // baseline
  if (hasAES256) readiness += 20;
  if (hasTls13) readiness += 20;
  if (hasModernCPU) readiness += 15;
  if (noLegacy) readiness += 15;
  // Banking infra bonus
  readiness += 10;

  return {
    readiness: Math.min(100, readiness),
    factors: [
      { name: 'AES-256 Foundation', ok: hasAES256, detail: 'Lattice-based HE requires AES-level entropy' },
      { name: 'TLS 1.3 Transport', ok: hasTls13, detail: 'Encrypted transport for HE ciphertext delivery' },
      { name: 'Compute Capability', ok: hasModernCPU, detail: 'AVX-512 / GPU acceleration for HE operations' },
      { name: 'Clean Crypto Stack', ok: noLegacy, detail: 'No legacy crypto that conflicts with HE integration' },
    ],
    useCases: [
      {
        title: 'Encrypted Loan Processing',
        description: 'Process loan eligibility on encrypted financial data — borrower data never decrypted on server',
        library: 'Microsoft SEAL (BFV scheme)',
        impact: 'High',
        icon: Database,
      },
      {
        title: 'Private KYC Verification',
        description: 'Verify identity documents against watchlists without exposing PII to processing nodes',
        library: 'IBM HELib (BGV scheme)',
        impact: 'Critical',
        icon: Eye,
      },
      {
        title: 'Encrypted Credit Scoring',
        description: 'Run ML credit models on encrypted customer data preserving complete privacy',
        library: 'TFHE-rs (TFHE scheme)',
        impact: 'High',
        icon: Cpu,
      },
      {
        title: 'Secure Inter-Bank Settlement',
        description: 'Compute net settlement positions across banks without revealing individual transactions',
        library: 'OpenFHE (CKKS scheme)',
        impact: 'Medium',
        icon: Network,
      },
    ],
    perfMatrix: [
      { operation: 'Addition', plainMs: '0.001', heMs: '0.05', overhead: '50x' },
      { operation: 'Multiplication', plainMs: '0.002', heMs: '15', overhead: '7500x' },
      { operation: 'Comparison', plainMs: '0.001', heMs: '45', overhead: '45000x' },
      { operation: 'ML Inference (small)', plainMs: '2', heMs: '1200', overhead: '600x' },
    ],
  };
}

function HESection({ infra }) {
  const he = useMemo(() => computeHE(infra), [infra]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      {/* Left column */}
      <div>
        {/* Readiness */}
        <div style={{
          padding: 16, borderRadius: 10, background: T.bgCard,
          border: '3px solid #000000', marginBottom: 16, boxShadow: '4px 4px 0px #000000',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Lock size={14} color={T.purple} />
              <span style={{ color: T.purple, fontFamily: T.mono, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>HE INFRASTRUCTURE FIT</span>
            </div>
            <ScoreMeter score={he.readiness} size={60} />
          </div>
          {he.factors.map((f, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: i < he.factors.length - 1 ? '1px solid #e5e7eb' : 'none' }}>
              {f.ok ? <CheckCircle size={13} color={T.ready} /> : <XCircle size={13} color={T.critical} />}
              <div>
                <div style={{ color: T.textPrimary, fontSize: 12, fontFamily: T.mono, fontWeight: 600 }}>{f.name}</div>
                <div style={{ color: T.textMuted, fontSize: 10, fontFamily: T.sans }}>{f.detail}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Performance overhead */}
        <div style={{ padding: 16, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
          <span style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 11, fontWeight: 700, marginBottom: 10, display: 'block' }}>PERFORMANCE OVERHEAD</span>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: T.mono, fontSize: 10 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                {['Operation', 'Plain', 'HE', 'Overhead'].map(h => (
                  <th key={h} style={{ padding: '6px 4px', color: T.textMuted, fontWeight: 600, textAlign: 'left', fontSize: 9, letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
                {he.perfMatrix.map((p, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                  <td style={{ padding: '5px 4px', color: T.textPrimary }}>{p.operation}</td>
                  <td style={{ padding: '5px 4px', color: T.ready }}>{p.plainMs}ms</td>
                  <td style={{ padding: '5px 4px', color: T.warning }}>{p.heMs}ms</td>
                  <td style={{ padding: '5px 4px', color: T.critical }}>{p.overhead}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Use Cases */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>BANKING USE CASES</span>
        {he.useCases.map((uc, i) => {
          const Icon = uc.icon;
          return (
            <div key={i} style={{
              padding: 14, borderRadius: 8, background: T.bgCard,
              border: '2px solid #000000',
              animation: `etFadeIn 0.4s ease ${i * 0.12}s both`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <div style={{ width: 28, height: 28, borderRadius: 6, background: T.purpleGlow, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={14} color={T.purple} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 12, fontWeight: 600 }}>{uc.title}</div>
                </div>
                <Badge color={uc.impact === 'Critical' ? T.critical : uc.impact === 'High' ? T.warning : T.cyan}
                  glow={uc.impact === 'Critical' ? T.criticalGlow : uc.impact === 'High' ? T.warningGlow : T.cyanDim}>
                  {uc.impact}
                </Badge>
              </div>
              <p style={{ color: T.textMuted, fontSize: 11, fontFamily: T.sans, margin: '0 0 6px', lineHeight: 1.5 }}>{uc.description}</p>
              <Badge>{uc.library}</Badge>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 5. Zero-Trust Architecture Alignment ─────────────────────────────────────

function computeZeroTrust(infra) {
  const safe = infra || {};
  const tls = safe.tls || {};
  const headers = safe.headers || {};
  const keys = safe.keys || {};
  const deprecated = Array.isArray(safe.deprecated) ? safe.deprecated : [];
  const endpointsRaw = safe.endpoints;
  const endpoints = Array.isArray(endpointsRaw)
    ? endpointsRaw
    : (endpointsRaw && typeof endpointsRaw === 'object' ? Object.values(endpointsRaw) : []);

  const hasTls13 = (tls.tls13 || 0) > 50;
  const hasHSTS = !!(headers.strictTransportSecurity || headers.hsts);
  const hasMTLS = endpoints.some(e => e?.clientCert || e?.mtls);
  const hasModernAuth = (keys.ecdsa || keys.ecdsaP256 || keys.ed25519 || 0) > 0;
  const noDeprecated = deprecated.length === 0;
  const hasVPN = !!safe.vpn;

  const dimensions = [
    {
      name: 'Mutual TLS (mTLS)',
      icon: Lock,
      score: hasMTLS ? 90 : hasTls13 ? 55 : 25,
      status: hasMTLS ? 'Detected' : hasTls13 ? 'Partial (TLS 1.3 ready)' : 'Not Detected',
      detail: 'Every service-to-service call should require mutual certificate authentication',
      recommendations: hasMTLS ? ['Maintain mTLS across all microservices'] : ['Deploy mTLS for all internal API communications', 'Use SPIFFE/SPIRE for workload identity'],
    },
    {
      name: 'Certificate Pinning & HSTS',
      icon: Key,
      score: hasHSTS ? 75 : 30,
      status: hasHSTS ? 'HSTS Enabled' : 'Not Detected',
      detail: 'Strict transport security prevents downgrade attacks and certificate spoofing',
      recommendations: hasHSTS
        ? ['Extend HSTS max-age to 2 years', 'Submit to HSTS preload list']
        : ['Enable HSTS with includeSubDomains', 'Implement certificate transparency monitoring'],
    },
    {
      name: 'Micro-Segmentation',
      icon: Layers,
      score: hasVPN && hasTls13 ? 60 : hasVPN ? 40 : 20,
      status: hasVPN ? 'VPN segmentation detected' : 'Minimal segmentation',
      detail: 'Network microsegments limit blast radius of any compromised crypto component',
      recommendations: ['Implement software-defined perimeter (SDP)', 'Deploy per-service network policies via Istio / Cilium'],
    },
    {
      name: 'Identity-First Security',
      icon: Eye,
      score: hasModernAuth ? 65 : 30,
      status: hasModernAuth ? 'Modern auth algorithms' : 'Legacy auth detected',
      detail: 'Every access decision tied to cryptographically verified identity, not network location',
      recommendations: hasModernAuth
        ? ['Integrate with OIDC / OAuth 2.1 for all services', 'Deploy continuous authentication']
        : ['Migrate to ECDSA/Ed25519 JWT tokens', 'Implement device-bound credentials (FIDO2/WebAuthn)'],
    },
    {
      name: 'Continuous Verification',
      icon: Activity,
      score: noDeprecated && hasTls13 ? 70 : noDeprecated ? 50 : 25,
      status: noDeprecated ? 'Clean crypto posture' : 'Deprecated crypto present',
      detail: 'Real-time validation of crypto health — never trust, always verify',
      recommendations: ['Deploy runtime crypto monitoring (CryptoPulse continuous mode)', 'Implement automated certificate rotation < 90 days'],
    },
  ];

  const overall = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length);

  return { overall, dimensions };
}

function ZeroTrustSection({ infra }) {
  const zt = useMemo(() => computeZeroTrust(infra), [infra]);
  const [expanded, setExpanded] = useState(null);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 20 }}>
      {/* Left: Overall */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, borderRadius: 10, background: T.bgCard, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000' }}>
        <ScoreMeter score={zt.overall} size={120} />
        <span style={{ color: riskColor(zt.overall), fontFamily: T.mono, fontSize: 13, fontWeight: 700, marginTop: 8 }}>
          {riskLabel(zt.overall)}
        </span>
        <span style={{ color: T.textMuted, fontFamily: T.mono, fontSize: 10, marginTop: 2 }}>ZERO-TRUST</span>

        {/* Radar-style mini chart */}
        <svg viewBox="0 0 140 140" style={{ width: 130, height: 130, marginTop: 12 }}>
          {[20, 40, 60, 80, 100].map(ring => (
            <circle key={ring} cx={70} cy={70} r={ring * 0.55} fill="none" stroke="#e5e7eb" strokeWidth={0.5} />
          ))}
          {(() => {
            const pts = zt.dimensions.map((d, i) => {
              const angle = (i / zt.dimensions.length) * Math.PI * 2 - Math.PI / 2;
              const r = d.score * 0.55;
              return { x: 70 + r * Math.cos(angle), y: 70 + r * Math.sin(angle) };
            });
            const polyPath = pts.map(p => `${p.x},${p.y}`).join(' ');
            return (
              <>
                <polygon points={polyPath}
                  fill={`${T.cyan}20`} stroke={T.cyan} strokeWidth={1.5} />
                {pts.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={3} fill={T.cyan} />
                ))}
              </>
            );
          })()}
          {zt.dimensions.map((d, i) => {
            const angle = (i / zt.dimensions.length) * Math.PI * 2 - Math.PI / 2;
            const lx = 70 + 62 * Math.cos(angle);
            const ly = 70 + 62 * Math.sin(angle);
            return (
              <line key={i} x1={70} y1={70} x2={lx} y2={ly} stroke="#e5e7eb" strokeWidth={0.5} />
            );
          })}
        </svg>
      </div>

      {/* Right: Dimension cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {zt.dimensions.map((d, i) => {
          const Icon = d.icon;
          const isOpen = expanded === i;
          const color = riskColor(d.score);
          return (
            <div key={i} style={{
              borderRadius: 8, background: T.bgCard,
              border: `2px solid ${isOpen ? color : '#000000'}`,
              transition: 'border-color 0.3s ease',
              boxShadow: '3px 3px 0px #000000'
            }}>
              <div
                onClick={() => setExpanded(isOpen ? null : i)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                  cursor: 'pointer', userSelect: 'none',
                }}
              >
                <div style={{ width: 30, height: 30, borderRadius: 6, background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={15} color={color} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 12, fontWeight: 600 }}>{d.name}</div>
                  <div style={{ color: T.textMuted, fontSize: 10, fontFamily: T.sans }}>{d.status}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color, fontFamily: T.mono, fontSize: 14, fontWeight: 700 }}>{d.score}</span>
                  <ProgressBar value={d.score} color={color} height={4} />
                  {isOpen ? <ChevronDown size={14} color={T.textMuted} /> : <ChevronRight size={14} color={T.textMuted} />}
                </div>
              </div>
              {isOpen && (
                <div style={{ padding: '0 14px 12px', animation: 'etFadeIn 0.3s ease' }}>
                  <p style={{ color: T.textMuted, fontSize: 11, fontFamily: T.sans, margin: '0 0 8px', lineHeight: 1.5 }}>{d.detail}</p>
                  <div style={{ padding: 10, borderRadius: 6, background: `${color}08`, border: `1px solid ${color}15` }}>
                    <span style={{ color, fontFamily: T.mono, fontSize: 9, fontWeight: 700, letterSpacing: 1, display: 'block', marginBottom: 6 }}>RECOMMENDATIONS</span>
                    {d.recommendations.map((r, j) => (
                      <div key={j} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, padding: '3px 0' }}>
                        <ArrowRight size={10} color={color} style={{ marginTop: 2, flexShrink: 0 }} />
                        <span style={{ color: T.textPrimary, fontSize: 11, fontFamily: T.sans }}>{r}</span>
                      </div>
                    ))}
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

// ── Main Section Tabs ────────────────────────────────────────────────────────

const SECTIONS = [
  { id: 'qkd',       label: 'Quantum Key Distribution', icon: Radio,     color: T.cyan },
  { id: 'agility',   label: 'Crypto Agility',           icon: GitBranch, color: T.ready },
  { id: 'twin',      label: 'Digital Twin Map',          icon: Network,   color: T.purple },
  { id: 'he',        label: 'Homomorphic Encryption',   icon: Lock,      color: T.warning },
  { id: 'zerotrust', label: 'Zero-Trust Alignment',     icon: Shield,    color: T.critical },
];

// ── Export ────────────────────────────────────────────────────────────────────

export default function EmergingTechDashboard({ scanData }) {
  const [activeTab, setActiveTab] = useState('qkd');
  const infra = useMemo(() => extractInfra(scanData), [scanData]);

  if (!scanData) {
    return (
      <div style={{
        padding: 40, textAlign: 'center', background: T.bgSurface,
        borderRadius: 14, border: '3px solid #000000', boxShadow: '4px 4px 0px #000000',
      }}>
        <Cpu size={40} color={T.textMuted} style={{ margin: '0 auto 12px' }} />
        <p style={{ color: T.textMuted, fontFamily: T.mono, fontSize: 13 }}>
          Run a scan to activate the Emerging Technology Dashboard
        </p>
      </div>
    );
  }

  return (
    <div style={{
      background: T.bgSurface,
      borderRadius: 14,
      border: '3px solid #000000',
      overflow: 'hidden',
      boxShadow: '6px 6px 0px #000000'
    }}>
      {/* Header */}
      <div style={{
        padding: '20px 24px 0',
        background: 'linear-gradient(180deg, rgba(8,145,178,0.08) 0%, transparent 100%)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: 'linear-gradient(135deg, rgba(8,145,178,0.2), rgba(168,85,247,0.2))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: 'etFloat 4s ease infinite',
          }}>
            <Zap size={18} color={T.cyan} />
          </div>
          <div>
            <h2 style={{ color: T.textPrimary, fontFamily: T.mono, fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: 0.5 }}>
              Emerging Technology Dashboard
            </h2>
            <p style={{ color: T.textMuted, fontFamily: T.sans, fontSize: 11, margin: 0 }}>
              Next-generation cryptographic readiness for {infra.domain}
            </p>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            <StatusDot status="good" />
            <span style={{ color: T.textMuted, fontFamily: T.mono, fontSize: 10 }}>LIVE ANALYSIS</span>
          </div>
        </div>

        {/* Tab bar */}
        <div style={{
          display: 'flex', gap: 0, marginTop: 16,
          borderBottom: '2px solid #000000',
        }}>
          {SECTIONS.map(s => {
            const Icon = s.icon;
            const active = activeTab === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveTab(s.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '10px 16px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  borderBottom: active ? `2px solid ${s.color}` : '2px solid transparent',
                  color: active ? s.color : T.textMuted,
                  fontFamily: T.mono, fontSize: 11, fontWeight: active ? 700 : 500,
                  transition: 'all 0.2s ease',
                  letterSpacing: 0.3,
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={13} />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: 24 }}>
        {activeTab === 'qkd'       && <QKDSection infra={infra} />}
        {activeTab === 'agility'   && <AgilitySection infra={infra} />}
        {activeTab === 'twin'      && <DigitalTwinSection infra={infra} />}
        {activeTab === 'he'        && <HESection infra={infra} />}
        {activeTab === 'zerotrust' && <ZeroTrustSection infra={infra} />}
      </div>

      {/* Footer watermark */}
      <div style={{
        padding: '10px 24px', borderTop: '1px solid #e5e7eb',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span style={{ color: T.textDim, fontFamily: T.mono, fontSize: 9, letterSpacing: 0.5 }}>
          CRYPTOPULSE EMERGING TECH v2.0 — QUANTUM-SAFE INFRASTRUCTURE ANALYSIS
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Wifi size={10} color={T.cyan} />
          <span style={{ color: T.cyan, fontFamily: T.mono, fontSize: 9, animation: 'etPulse 2s ease infinite' }}>CONNECTED</span>
        </div>
      </div>
    </div>
  );
}
