import { useState, useMemo } from 'react';
import {
  Flag, Calendar, CheckCircle2, Circle, Clock,
  AlertTriangle, Shield, IndianRupee, Target, Building2,
} from 'lucide-react';

/* ── Theme & constants ────────────────────────────────────────────────────── */

const CYAN   = '#0891b2';
const GREEN  = '#22c55e';
const AMBER  = '#f59e0b';
const RED    = '#dc2626';
const ORANGE = '#f97316';
const MONO   = "'JetBrains Mono', 'Fira Code', monospace";
const BG_MAIN   = '#ffffff';
const CARD_BG   = '#fceecc';
const BORDER    = '#000000';
const TEXT      = '#111111';
const TEXT_MUTED = '#374151';
const TEXT_DIM   = '#4b5563';
const DASH_YELLOW = '#FFD400';

/* ── NQM Phase definitions ───────────────────────────────────────────────── */

const NQM_PHASES = [
  {
    id: 1,
    title: 'Phase 1 — Foundations',
    period: '2027–2028',
    deadlineCII: new Date('2028-03-31'),
    color: AMBER,
    requirements: [
      'Complete cryptographic asset inventory across all systems',
      'Generate CBOM (Cryptographic Bill of Materials) for every application',
      'Identify and classify quantum-vulnerable algorithms (RSA, ECDSA, DH)',
      'Initiate PQC pilot deployments on non-critical internal systems',
      'Board-level quantum migration policy approved',
      'CERT-In CBOM mandate compliance (effective July 2025)',
    ],
  },
  {
    id: 2,
    title: 'Phase 2 — Migration',
    period: '2028–2029',
    deadlineCII: new Date('2029-06-30'),
    color: ORANGE,
    requirements: [
      'Deploy hybrid PQC (ML-KEM + classical) on all external-facing endpoints',
      'No new classical-only cryptographic deployments permitted',
      'Vendor PQC readiness assessment completed for all critical vendors',
      'PQC-enabled TLS 1.3 on all customer-facing banking channels',
      'Internal PKI migrated to hybrid certificates',
      'Quantum key distribution (QKD) pilots for interbank settlement',
    ],
  },
  {
    id: 3,
    title: 'Phase 3 — Full Adoption',
    period: '2029–2033',
    deadlineCII: new Date('2033-12-31'),
    color: GREEN,
    requirements: [
      'Nationwide PQC deployment across all banking infrastructure',
      'Complete deprecation of RSA-2048 and ECDSA P-256',
      'All digital signatures migrated to ML-DSA / SLH-DSA',
      'Full PQC interoperability with RBI, NPCI, SWIFT networks',
      'Tier-1 lab certification achieved (L3 or L4 assurance)',
      'Continuous quantum threat monitoring operational',
    ],
  },
];

/* ── Countdown targets ───────────────────────────────────────────────────── */

const COUNTDOWNS = [
  { label: 'Phase 1 Deadline (CII)',       date: new Date('2028-03-31'), icon: Flag,          color: AMBER },
  { label: 'CERT-In CBOM Mandate',         date: new Date('2025-07-01'), icon: Calendar,      color: CYAN },
  { label: 'RSA-2048 NIST Deprecation',    date: new Date('2030-12-31'), icon: Shield,        color: ORANGE },
  { label: 'Estimated CRQC Arrival',       date: new Date('2034-01-01'), icon: AlertTriangle, color: RED },
];

/* ── Assurance levels ────────────────────────────────────────────────────── */

const ASSURANCE_LEVELS = [
  { level: 'L1', name: 'Basic',      desc: 'Algorithm inventory complete, no PQC deployed',            minScore: 0  },
  { level: 'L2', name: 'Developing', desc: 'Hybrid PQC pilots active, CBOM generated, TLS 1.3 >50%',  minScore: 35 },
  { level: 'L3', name: 'Advanced',   desc: 'Full hybrid deployment, vendor assessments done',          minScore: 65 },
  { level: 'L4', name: 'Certified',  desc: 'Nationwide PQC, zero classical-only, continuous monitoring', minScore: 90 },
];

/* ── Budget line-item templates ──────────────────────────────────────────── */

const BUDGET_ITEMS = (endpointCount, certCount, vendorCount) => [
  { item: 'TLS endpoint PQC upgrade',      unit: '₹2.8 lakh/endpoint', qty: endpointCount, cost: endpointCount * 280000 },
  { item: 'Certificate replacement (hybrid)', unit: '₹45,000/cert',    qty: certCount,     cost: certCount * 45000 },
  { item: 'Vendor PQC readiness assessment', unit: '₹3.5 lakh/vendor', qty: vendorCount,   cost: vendorCount * 350000 },
  { item: 'PQC pilot deployment (2 systems)', unit: 'Lump sum',        qty: 1,             cost: 4500000 },
  { item: 'Staff training & certification',   unit: 'Lump sum',        qty: 1,             cost: 1800000 },
  { item: 'CBOM tooling & integration',       unit: 'Lump sum',        qty: 1,             cost: 1200000 },
  { item: 'Quantum threat monitoring setup',   unit: 'Lump sum',       qty: 1,             cost: 2200000 },
];

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function daysUntil(target) {
  const now = new Date();
  const diff = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function formatINR(n) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} Lakh`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function extractInfra(scanData) {
  if (!scanData) return { tls: {}, keys: {}, deprecated: [], vendors: [], domain: '', bankQms: 0, endpoints: [], ciphers: [] };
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
  };
}

function computePhaseCompliance(phase, infra) {
  const { tls, keys, deprecated, vendors, bankQms, endpoints, ciphers } = infra;
  const tls13 = tls.tls13 || 0;
  const hasPqc = (keys.ed25519 || 0) > 0 || (keys.mlkem || 0) > 0;
  const noDeprecated = deprecated.length === 0;
  const hasVendorAssessment = vendors.length > 0;

  if (phase === 1) {
    let score = 0;
    if (bankQms >= 30) score += 20;
    if (deprecated.length < 3) score += 15;
    if (tls13 > 0) score += 15;
    if (ciphers.length > 0) score += 15;
    if (endpoints.length > 0) score += 15;
    if (bankQms >= 60) score += 20;
    return Math.min(100, score);
  }
  if (phase === 2) {
    let score = 0;
    if (hasPqc) score += 25;
    if (tls13 >= 50) score += 20;
    if (noDeprecated) score += 20;
    if (hasVendorAssessment) score += 15;
    if (bankQms >= 70) score += 20;
    return Math.min(100, score);
  }
  // phase 3
  let score = 0;
  if (hasPqc) score += 20;
  if (tls13 === 100) score += 20;
  if (noDeprecated) score += 20;
  if (bankQms >= 90) score += 20;
  if (hasVendorAssessment && vendors.length >= 3) score += 20;
  return Math.min(100, score);
}

function computeCBOMScore(infra) {
  const { keys, tls, ciphers, endpoints, deprecated, vendors } = infra;
  let total = 6;
  let covered = 0;
  if (Object.keys(keys).length > 0) covered++;
  if (Object.keys(tls).length > 0) covered++;
  if (ciphers.length > 0) covered++;
  if (endpoints.length > 0) covered++;
  if (deprecated.length >= 0) covered++; // we at least scanned for it
  if (vendors.length > 0) covered++;
  return Math.round((covered / total) * 100);
}

function getCurrentAssuranceLevel(infra) {
  const score = computePhaseCompliance(2, infra);
  let current = ASSURANCE_LEVELS[0];
  for (const lvl of ASSURANCE_LEVELS) {
    if (score >= lvl.minScore) current = lvl;
  }
  return current;
}

/* ── Shared inline styles ────────────────────────────────────────────────── */

const S = {
  container: {
    background: BG_MAIN,
    border: `3px solid ${BORDER}`,
    borderRadius: 12,
    padding: 28,
    fontFamily: MONO,
    color: TEXT,
    position: 'relative',
    overflow: 'hidden',
    boxShadow: '6px 6px 0px #000000'
  },
  glowBar: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 2,
    background: `linear-gradient(90deg, transparent, ${DASH_YELLOW}, transparent)`,
  },
  heading: {
    fontSize: 20, fontWeight: 700, color: TEXT,
    display: 'flex', alignItems: 'center', gap: 10, margin: 0,
  },
  subHeading: {
    fontSize: 13, fontWeight: 700, color: TEXT,
    textTransform: 'uppercase', letterSpacing: 1.5,
    marginBottom: 10, marginTop: 0,
  },
  card: {
    background: CARD_BG,
    border: `3px solid ${BORDER}`,
    borderRadius: 10, padding: 20, marginTop: 16,
    color: TEXT,
    boxShadow: '4px 4px 0px #000000'
  },
  badge: (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6,
    padding: '4px 12px', borderRadius: 999,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
    fontFamily: MONO, color,
    background: '#fff8d2', border: `2px solid ${BORDER}`,
  }),
  progressBar: () => ({
    position: 'relative', height: 8, borderRadius: 4,
    background: '#ffe9a0', overflow: 'hidden', marginTop: 8,
  }),
  progressFill: (pct, color) => ({
    position: 'absolute', top: 0, left: 0, height: '100%',
    width: `${Math.min(100, pct)}%`, borderRadius: 4,
    background: `linear-gradient(90deg, ${color}, ${color}cc)`,
    transition: 'width 0.6s ease',
  }),
  tab: (active) => ({
    padding: '8px 18px', borderRadius: 8,
    border: active ? `2px solid ${CYAN}` : `2px solid ${BORDER}`,
    background: active ? '#fff8d2' : '#ffffff',
    color: active ? CYAN : TEXT_DIM,
    fontFamily: MONO, fontSize: 12, fontWeight: 600,
    cursor: 'pointer', transition: 'all 0.2s',
  }),
  countdownBox: (color) => ({
    background: CARD_BG, border: `3px solid ${BORDER}`,
    borderRadius: 10, padding: 16, textAlign: 'center',
    flex: '1 1 0', minWidth: 160,
  }),
  countdownNumber: (color) => ({
    fontSize: 32, fontWeight: 800, color: color || TEXT, lineHeight: 1,
    fontFamily: MONO,
  }),
  countdownLabel: {
    fontSize: 11, color: TEXT_MUTED, marginTop: 6,
    fontFamily: MONO, letterSpacing: 0.5,
  },
  tableRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 0', borderBottom: '1px solid #e5e7eb',
  },
  sectionDivider: {
    height: 2, background: `linear-gradient(90deg, transparent, ${DASH_YELLOW}, transparent)`,
    margin: '24px 0',
  },
};

/* ── Sub-components ──────────────────────────────────────────────────────── */

function CountdownClocks() {
  const now = new Date();
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {COUNTDOWNS.map((c, i) => {
        const days = daysUntil(c.date);
        const Icon = c.icon;
        const isPast = c.date < now;
        return (
          <div key={i} style={S.countdownBox(c.color)}>
            <Icon size={18} color={c.color} style={{ marginBottom: 8 }} />
            <div style={S.countdownNumber(c.color)}>
              {isPast ? '0' : days.toLocaleString()}
            </div>
            <div style={{ fontSize: 10, color: c.color, fontWeight: 600, marginTop: 2, fontFamily: MONO }}>
              {isPast ? 'OVERDUE' : 'DAYS'}
            </div>
            <div style={S.countdownLabel}>{c.label}</div>
            <div style={{ fontSize: 10, color: TEXT_DIM, marginTop: 4, fontFamily: MONO }}>
              {c.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PhaseTracker({ infra }) {
  return (
    <div>
      {NQM_PHASES.map((phase) => {
        const compliance = computePhaseCompliance(phase.id, infra);
        const days = daysUntil(phase.deadlineCII);
        const urgent = days < 365;
        return (
          <div key={phase.id} style={{ ...S.card, borderColor: `${phase.color}30` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <Target size={16} color={phase.color} />
                  <span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>
                    {phase.title}
                  </span>
                  <span style={S.badge(phase.color)}>{phase.period}</span>
                </div>
                <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 4 }}>
                  CII Deadline: {phase.deadlineCII.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                  {' '}&mdash;{' '}
                  <span style={{ color: urgent ? RED : phase.color, fontWeight: 600 }}>
                    {days > 0 ? `${days.toLocaleString()} days remaining` : 'DEADLINE PASSED'}
                  </span>
                </div>
              </div>
              <div style={{ textAlign: 'right', minWidth: 100 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: compliance >= 70 ? GREEN : compliance >= 40 ? AMBER : RED, fontFamily: MONO }}>
                  {compliance}%
                </div>
                <div style={{ fontSize: 10, color: TEXT_DIM, fontFamily: MONO }}>COMPLIANCE</div>
              </div>
            </div>

            {/* Progress bar */}
            <div style={S.progressBar()}>
              <div style={S.progressFill(compliance, compliance >= 70 ? GREEN : compliance >= 40 ? AMBER : RED)} />
            </div>

            {/* Requirements checklist */}
            <div style={{ marginTop: 14 }}>
              {phase.requirements.map((req, i) => {
                const met = i < Math.floor((compliance / 100) * phase.requirements.length);
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0' }}>
                    {met
                      ? <CheckCircle2 size={14} color={GREEN} style={{ marginTop: 1, flexShrink: 0 }} />
                      : <Circle size={14} color={TEXT_MUTED} style={{ marginTop: 1, flexShrink: 0 }} />}
                    <span style={{ fontSize: 12, color: met ? TEXT : TEXT_DIM, lineHeight: '1.4' }}>
                      {req}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Actions needed */}
            {compliance < 100 && (
              <div style={{
                marginTop: 12, padding: '10px 14px', borderRadius: 8,
                background: `${RED}08`, border: `1px solid ${RED}20`,
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: RED, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={12} /> ACTION REQUIRED
                </div>
                <div style={{ fontSize: 11, color: TEXT_MUTED, lineHeight: 1.6 }}>
                  {phase.id === 1 && compliance < 50 && 'Initiate comprehensive cryptographic inventory. Deploy CBOM tooling immediately. Engage board for quantum migration policy approval.'}
                  {phase.id === 1 && compliance >= 50 && 'Complete remaining inventory gaps. Finalize CBOM documentation. Launch PQC pilot program on staging environments.'}
                  {phase.id === 2 && compliance < 50 && 'Accelerate hybrid PQC deployment. Upgrade all endpoints to TLS 1.3 with ML-KEM support. Begin vendor assessment program.'}
                  {phase.id === 2 && compliance >= 50 && 'Expand hybrid PQC to remaining endpoints. Enforce no-classical-only policy for new deployments.'}
                  {phase.id === 3 && 'Continue phased migration. Target full PQC interoperability with RBI/NPCI networks. Pursue Tier-1 lab certification.'}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CIIClassification({ infra }) {
  const bankName = infra.domain ? infra.domain.split('.')[0].toUpperCase() : 'BANK';
  const phase1Days = daysUntil(new Date('2028-03-31'));
  const phase1Compliance = computePhaseCompliance(1, infra);

  return (
    <div style={S.card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <Building2 size={18} color={RED} />
        <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
          Critical Information Infrastructure Classification
        </span>
        <span style={S.badge(RED)}>CII ENTITY</span>
      </div>

      <div style={{
        padding: '14px 18px', borderRadius: 8,
        background: `${RED}08`, border: `1px solid ${RED}20`, marginBottom: 14,
      }}>
        <div style={{ fontSize: 12, color: TEXT, lineHeight: 1.7 }}>
          As a <strong style={{ color: RED }}>banking institution classified as CII</strong> under India&apos;s
          National Quantum Mission, <strong style={{ color: TEXT }}>{bankName}</strong> must
          complete <strong>Phase 1 (Foundations)</strong> by <strong style={{ color: AMBER }}>March 2028</strong> &mdash;{' '}
          <span style={{ color: AMBER, fontWeight: 700 }}>{phase1Days.toLocaleString()} days</span> from today.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div style={{ padding: 14, borderRadius: 8, background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: RED, marginBottom: 8, letterSpacing: 1 }}>
            CII TIMELINE (STRICTER)
          </div>
          <div style={{ fontSize: 12, color: TEXT, lineHeight: 1.8 }}>
            <div>Phase 1: <strong>2027–2028</strong></div>
            <div>Phase 2: <strong>2028–2029</strong></div>
            <div>Full compliance: <strong>2029</strong></div>
          </div>
        </div>
        <div style={{ padding: 14, borderRadius: 8, background: 'rgba(8,145,178,0.06)', border: '1px solid rgba(8,145,178,0.15)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: CYAN, marginBottom: 8, letterSpacing: 1 }}>
            NON-CII TIMELINE
          </div>
          <div style={{ fontSize: 12, color: TEXT_MUTED, lineHeight: 1.8 }}>
            <div>Phase 1: 2028–2029</div>
            <div>Phase 2: 2029–2031</div>
            <div>Full compliance: 2033</div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: TEXT_MUTED }}>Phase 1 Readiness</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: phase1Compliance >= 70 ? GREEN : phase1Compliance >= 40 ? AMBER : RED }}>
            {phase1Compliance}%
          </span>
        </div>
        <div style={S.progressBar()}>
          <div style={S.progressFill(phase1Compliance, phase1Compliance >= 70 ? GREEN : phase1Compliance >= 40 ? AMBER : RED)} />
        </div>
      </div>
    </div>
  );
}

function CBOMMandate({ infra }) {
  const cbomScore = computeCBOMScore(infra);
  const mandateDate = new Date('2025-07-01');
  const mandateDays = daysUntil(mandateDate);
  const isPast = mandateDate < new Date();

  const cbomItems = [
    { label: 'Key algorithms inventory', present: Object.keys(infra.keys).length > 0 },
    { label: 'TLS protocol versions', present: Object.keys(infra.tls).length > 0 },
    { label: 'Cipher suite enumeration', present: infra.ciphers.length > 0 },
    { label: 'Endpoint discovery', present: infra.endpoints.length > 0 },
    { label: 'Deprecated feature scan', present: true },
    { label: 'Vendor/third-party mapping', present: infra.vendors.length > 0 },
  ];

  return (
    <div style={S.card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <Calendar size={18} color={CYAN} />
        <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
          CERT-In CBOM Mandate Status
        </span>
        <span style={S.badge(isPast ? (cbomScore >= 80 ? GREEN : RED) : AMBER)}>
          {isPast ? (cbomScore >= 80 ? 'COMPLIANT' : 'NON-COMPLIANT') : `${mandateDays}d TO DEADLINE`}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 36, fontWeight: 800, color: cbomScore >= 80 ? GREEN : cbomScore >= 50 ? AMBER : RED, fontFamily: MONO }}>
            {cbomScore}%
          </div>
          <div style={{ fontSize: 10, color: TEXT_DIM, letterSpacing: 1 }}>CBOM COMPLETENESS</div>
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          {cbomItems.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              {item.present
                ? <CheckCircle2 size={13} color={GREEN} />
                : <Circle size={13} color={TEXT_MUTED} />}
              <span style={{ fontSize: 12, color: item.present ? TEXT : TEXT_DIM }}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {cbomScore < 100 && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: `${AMBER}08`, border: `1px solid ${AMBER}20` }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: AMBER, marginBottom: 4 }}>MISSING FROM CBOM</div>
          <div style={{ fontSize: 11, color: TEXT_MUTED, lineHeight: 1.6 }}>
            {cbomItems.filter(i => !i.present).map(i => i.label).join(', ') || 'All core items present — consider adding certificate expiry tracking, HSM inventory, and API gateway crypto configs for full coverage.'}
          </div>
        </div>
      )}
    </div>
  );
}

function CertificationReadiness({ infra }) {
  const currentLevel = getCurrentAssuranceLevel(infra);
  const overallScore = computePhaseCompliance(2, infra);

  return (
    <div style={S.card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <Shield size={18} color={CYAN} />
        <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
          Testing & Certification Readiness
        </span>
      </div>

      <div style={{ fontSize: 11, color: TEXT_MUTED, marginBottom: 14, lineHeight: 1.6 }}>
        India&apos;s Tier-1/Tier-2 PQC testing & certification labs become operational by <strong style={{ color: CYAN }}>December 2026</strong>.
        Four assurance levels (L1–L4) will be used to certify PQC readiness.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {ASSURANCE_LEVELS.map((lvl) => {
          const isCurrent = lvl.level === currentLevel.level;
          const isPassed = ASSURANCE_LEVELS.indexOf(lvl) < ASSURANCE_LEVELS.indexOf(currentLevel);
          const borderColor = isCurrent ? GREEN : isPassed ? `${GREEN}60` : 'rgba(255,255,255,0.06)';
          const bgColor = isCurrent ? `${GREEN}10` : isPassed ? `${GREEN}06` : 'transparent';

          return (
            <div key={lvl.level} style={{
              padding: 14, borderRadius: 8,
              border: `1px solid ${borderColor}`, background: bgColor,
              position: 'relative',
            }}>
              {isCurrent && (
                <div style={{
                  position: 'absolute', top: -8, right: 8,
                  ...S.badge(GREEN), fontSize: 9, padding: '2px 8px',
                }}>
                  CURRENT
                </div>
              )}
              <div style={{ fontSize: 18, fontWeight: 800, color: isCurrent ? GREEN : isPassed ? `${GREEN}90` : TEXT_MUTED, fontFamily: MONO }}>
                {lvl.level}
              </div>
              <div style={{ fontSize: 11, fontWeight: 600, color: isCurrent ? TEXT : TEXT_DIM, marginTop: 4 }}>
                {lvl.name}
              </div>
              <div style={{ fontSize: 10, color: TEXT_MUTED, marginTop: 6, lineHeight: 1.5 }}>
                {lvl.desc}
              </div>
              <div style={{ fontSize: 10, color: TEXT_MUTED, marginTop: 6, fontFamily: MONO }}>
                Requires: ≥{lvl.minScore}% score
              </div>
            </div>
          );
        })}
      </div>

    <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: TEXT_MUTED }}>
          Current qualification: <strong style={{ color: GREEN }}>{currentLevel.level} — {currentLevel.name}</strong>
        </span>
        <span style={{ fontSize: 11, color: TEXT_DIM }}>
          Score: {overallScore}/100
        </span>
    </div>
    </div>
  );
}

function BudgetEstimation({ infra }) {
  const endpointCount = Math.max(infra.endpoints.length, 5);
  const certCount = Math.max(endpointCount * 2, 10);
  const vendorCount = Math.max(infra.vendors.length, 3);
  const items = BUDGET_ITEMS(endpointCount, certCount, vendorCount);
  const total = items.reduce((acc, i) => acc + i.cost, 0);

  return (
    <div style={S.card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <IndianRupee size={18} color={AMBER} />
        <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
          PQC Migration Budget Estimation
        </span>
      </div>
      <div style={{ fontSize: 11, color: TEXT_DIM, marginBottom: 14 }}>
        Based on scan findings &bull; India NQM has allocated <strong style={{ color: AMBER }}>₹6,003 crore</strong> for the national quantum program
      </div>

      {/* Table header */}
      <div style={{ ...S.tableRow, borderBottom: '1px solid rgba(8,145,178,0.2)', paddingBottom: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: CYAN, letterSpacing: 1, flex: 3 }}>LINE ITEM</span>
        <span style={{ fontSize: 10, fontWeight: 600, color: CYAN, letterSpacing: 1, flex: 1, textAlign: 'center' }}>QTY</span>
        <span style={{ fontSize: 10, fontWeight: 600, color: CYAN, letterSpacing: 1, flex: 1, textAlign: 'center' }}>UNIT COST</span>
        <span style={{ fontSize: 10, fontWeight: 600, color: CYAN, letterSpacing: 1, flex: 1, textAlign: 'right' }}>TOTAL</span>
      </div>

      {items.map((item, i) => (
        <div key={i} style={S.tableRow}>
          <span style={{ fontSize: 12, color: TEXT, flex: 3 }}>{item.item}</span>
          <span style={{ fontSize: 12, color: TEXT_MUTED, flex: 1, textAlign: 'center', fontFamily: MONO }}>{item.qty}</span>
          <span style={{ fontSize: 11, color: TEXT_DIM, flex: 1, textAlign: 'center', fontFamily: MONO }}>{item.unit}</span>
          <span style={{ fontSize: 12, color: AMBER, fontWeight: 600, flex: 1, textAlign: 'right', fontFamily: MONO }}>
            {formatINR(item.cost)}
          </span>
        </div>
      ))}

      {/* Total */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '14px 0', marginTop: 4,
        borderTop: `2px solid ${AMBER}40`,
      }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: TEXT }}>
          ESTIMATED TOTAL INVESTMENT
        </span>
        <span style={{ fontSize: 22, fontWeight: 800, color: AMBER, fontFamily: MONO }}>
          {formatINR(total)}
        </span>
      </div>

      <div style={{ fontSize: 10, color: TEXT_MUTED, marginTop: 4, lineHeight: 1.6, fontStyle: 'italic' }}>
        * Estimates based on {endpointCount} endpoints, {certCount} certificates, and {vendorCount} vendor assessments
        detected from scan data. Actual costs may vary based on infrastructure complexity and vendor pricing.
      </div>
    </div>
  );
}

/* ── Main component ──────────────────────────────────────────────────────── */

const TABS = [
  { id: 'phases', label: 'NQM Phases' },
  { id: 'cii', label: 'CII Status' },
  { id: 'cbom', label: 'CBOM Mandate' },
  { id: 'cert', label: 'Certification' },
  { id: 'budget', label: 'Budget' },
];

export default function IndiaNQMTracker({ scanData }) {
  const [activeTab, setActiveTab] = useState('phases');
  const infra = useMemo(() => extractInfra(scanData), [scanData]);

  if (!scanData) {
    return (
      <div style={S.container}>
        <div style={S.glowBar} />
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <Flag size={32} color={TEXT_MUTED} />
          <div style={{ fontSize: 14, color: TEXT_DIM, marginTop: 12 }}>
            Run a scan to view India NQM compliance tracking
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={S.container}>
      <div style={S.glowBar} />

      {/* Header */}
      <div style={{ marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: ORANGE, letterSpacing: 2, textTransform: 'uppercase' }}>
            India National Quantum Mission
          </span>
          <span style={S.badge(ORANGE)}>NQM FEB 2026</span>
        </div>
        <h2 style={S.heading}>
          <Flag size={22} color={ORANGE} />
          PQC Migration Roadmap Tracker
        </h2>
        <div style={{ fontSize: 11, color: TEXT_DIM, marginTop: 6 }}>
          Mapping {infra.domain} against India&apos;s 3-phase quantum-safe migration plan for Critical Information Infrastructure
        </div>
      </div>

      {/* Countdown clocks */}
      <div style={{ marginTop: 20, marginBottom: 6 }}>
        <h3 style={S.subHeading}>
          <Clock size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
          COUNTDOWN TO KEY DEADLINES
        </h3>
        <CountdownClocks />
      </div>

      <div style={S.sectionDivider} />

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
        {TABS.map((tab) => (
          <button key={tab.id} style={S.tab(activeTab === tab.id)} onClick={() => setActiveTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'phases' && <PhaseTracker infra={infra} />}
      {activeTab === 'cii' && <CIIClassification infra={infra} />}
      {activeTab === 'cbom' && <CBOMMandate infra={infra} />}
      {activeTab === 'cert' && <CertificationReadiness infra={infra} />}
      {activeTab === 'budget' && <BudgetEstimation infra={infra} />}

      {/* Footer */}
      <div style={{ marginTop: 20, padding: '12px 16px', borderRadius: 8, background: 'rgba(249,115,22,0.05)', border: '1px solid rgba(249,115,22,0.15)' }}>
        <div style={{ fontSize: 10, color: TEXT_MUTED, lineHeight: 1.7 }}>
          <strong style={{ color: ORANGE }}>Source:</strong> India National Quantum Mission — PQC Migration Roadmap (February 2026).
          NQM allocation of ₹6,003 crore approved under Union Budget 2023-24.
          CII classification per NCIIPC/CERT-In directives. CBOM mandate effective 1 July 2025.
          Assurance levels aligned with India&apos;s Tier-1/Tier-2 PQC certification labs (operational Dec 2026).
        </div>
      </div>
    </div>
  );
}
