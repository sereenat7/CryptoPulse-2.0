import { useState, useEffect, useRef } from 'react';
import {
  Shield, AlertTriangle, ExternalLink, Clock, Zap,
  Globe, Eye, Target, Activity, ChevronRight
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

/* ── Inject keyframes once ──────────────────────────────────────── */
const STYLE_ID = 'ti-keyframes';
function injectKeyframes() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ti-fadeUp {
      from { opacity: 0; transform: translateY(24px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ti-pulse {
      0%, 100% { opacity: 1; }
      50%      { opacity: 0.5; }
    }
    @keyframes ti-countGlow {
      0%, 100% { text-shadow: 0 0 12px rgba(220, 38, 38, 0.4); }
      50%      { text-shadow: 0 0 32px rgba(220, 38, 38, 0.9), 0 0 64px rgba(220, 38, 38, 0.4); }
    }
    @keyframes ti-scanLine {
      0%   { transform: translateX(-100%); }
      100% { transform: translateX(200%); }
    }
    @keyframes ti-borderPulse {
      0%, 100% { border-color: rgba(8, 145, 178, 0.2); }
      50%      { border-color: rgba(8, 145, 178, 0.5); }
    }
    @keyframes ti-dotPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(8, 145, 178, 0.4); }
      50%      { box-shadow: 0 0 0 8px rgba(8, 145, 178, 0); }
    }
    @keyframes ti-shimmer {
      0%   { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    @keyframes ti-float {
      0%, 100% { transform: translateY(0); }
      50%      { transform: translateY(-6px); }
    }
    @keyframes ti-rotate {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
}

/* ── Theme constants ────────────────────────────────────────────── */
const T = {
  bgMain: '#0a0a0a',
  bgSurface: 'rgba(18,18,18,0.95)',
  bgCard: 'rgba(24,24,24,0.9)',
  accentCyan: '#0891b2',
  accentAmber: '#d97706',
  accentRed: '#dc2626',
  accentGreen: '#22c55e',
  textPrimary: '#e5e5e5',
  textMuted: '#525252',
  textSecondary: '#a3a3a3',
  fontMono: "'JetBrains Mono', 'Fira Code', monospace",
  border: 'rgba(38,38,38,0.8)',
  borderCyan: 'rgba(8,145,178,0.2)',
};

/* ── CRQC Scenario Data ─────────────────────────────────────────── */
const CRQC_SCENARIOS = [
  { label: 'Optimistic', year: 2035, color: T.accentGreen, desc: 'Conservative industry estimate' },
  { label: 'Baseline (NIST)', year: 2031, color: T.accentAmber, desc: 'NIST/NSA planning horizon' },
  { label: 'Aggressive', year: 2028, color: T.accentRed, desc: 'Nation-state accelerated program' },
];

/* ── Timeline Data ──────────────────────────────────────────────── */
const TIMELINE_EVENTS = [
  { year: 2019, month: 'Oct', title: 'Google Quantum Supremacy', desc: 'Sycamore processor achieves quantum supremacy with 53 qubits, completing task in 200s vs 10,000 years classical.', icon: Zap, past: true },
  { year: 2023, month: 'Dec', title: 'IBM Condor (1,121 Qubits)', desc: 'IBM unveils Condor, the first quantum processor exceeding 1,000 qubits. Utility-scale quantum computing begins.', icon: Activity, past: true },
  { year: 2024, month: 'Aug', title: 'NIST FIPS 203/204/205', desc: 'NIST publishes first post-quantum cryptography standards: ML-KEM, ML-DSA, SLH-DSA. Migration mandate begins.', icon: Shield, past: true },
  { year: 2025, month: 'Mar', title: 'Chrome Ships ML-KEM', desc: 'Google Chrome enables ML-KEM (Kyber) hybrid key exchange by default for all TLS connections worldwide.', icon: Globe, past: true },
  { year: 2026, month: 'Jan', title: 'India National Quantum Mission', desc: 'India\'s NQM Phase-2 targets 100+ qubit systems. RBI mandates PQC readiness assessment for all scheduled banks.', icon: Target, past: true },
  { year: 2028, month: 'Jan', title: 'RSA-2048 Deprecated', desc: 'NIST deprecates RSA-2048 and ECC P-256. All federal systems must complete PQC migration. Banking sector follows.', icon: AlertTriangle, past: false },
  { year: 2031, month: 'Jan', title: 'CRQC Estimate (Baseline)', desc: 'Estimated arrival of Cryptographically Relevant Quantum Computer capable of breaking RSA-2048 in hours.', icon: Zap, past: false },
  { year: 2035, month: 'Jan', title: 'RSA/ECC Disallowed', desc: 'All classical asymmetric cryptography disallowed in federal/financial systems globally. Full PQC-only era begins.', icon: Shield, past: false },
];

/* ── Threat Actor Profiles ──────────────────────────────────────── */
const THREAT_ACTORS = [
  {
    name: 'Salt Typhoon',
    origin: 'China (MSS)',
    icon: Globe,
    color: '#ef4444',
    targets: ['Telecom Providers', 'Banking/SWIFT', 'Government Networks'],
    ttps: ['Harvest Now, Decrypt Later', 'Network traffic interception', 'Supply chain compromise', 'Long-term persistent access'],
    quantumRelevance: 'HIGH - Actively harvesting encrypted financial data for future quantum decryption. Confirmed by FBI/CISA Dec 2024.',
    campaigns: ['Telecom metadata harvesting (2023-24)', 'SWIFT network reconnaissance'],
  },
  {
    name: 'Volt Typhoon',
    origin: 'China (PLA)',
    icon: Zap,
    color: '#f59e0b',
    targets: ['Critical Infrastructure', 'Energy/Water', 'Financial Systems'],
    ttps: ['Living-off-the-land techniques', 'Pre-positioned access for disruption', 'Zero-day exploitation', 'Credential harvesting'],
    quantumRelevance: 'HIGH - Pre-positioning in critical infrastructure suggests preparation for quantum-era operations.',
    campaigns: ['US critical infrastructure infiltration (2023)', 'Guam military base networks'],
  },
  {
    name: 'Cozy Bear (APT29)',
    origin: 'Russia (SVR)',
    icon: Eye,
    color: '#8b5cf6',
    targets: ['Government/Diplomatic', 'Financial Sector', 'Think Tanks'],
    ttps: ['Spear phishing with zero-days', 'Cloud service exploitation', 'Encrypted comms interception', 'SolarWinds-style supply chain'],
    quantumRelevance: 'MEDIUM - Known to stockpile encrypted diplomatic/financial communications for future decryption.',
    campaigns: ['SolarWinds (2020)', 'Microsoft cloud breach (2024)', 'European banking recon'],
  },
];

/* ── Helpers ─────────────────────────────────────────────────────── */
function daysUntil(dateStr) {
  const target = new Date(dateStr);
  const now = new Date();
  return Math.max(0, Math.ceil((target - now) / 86400000));
}

function cvssColor(score) {
  if (score >= 9) return T.accentRed;
  if (score >= 7) return '#f97316';
  if (score >= 4) return T.accentAmber;
  return T.accentGreen;
}

function severityColor(sev) {
  const s = (sev || '').toUpperCase();
  if (s === 'CRITICAL') return T.accentRed;
  if (s === 'HIGH') return '#f97316';
  if (s === 'MEDIUM') return T.accentAmber;
  return T.accentGreen;
}

/* ── Section Wrapper ────────────────────────────────────────────── */
function Section({ title, icon: Icon, children, delay = 0 }) {
  return (
    <div style={{
      marginBottom: '2.5rem',
      animation: `ti-fadeUp 0.6s ease-out ${delay}s both`,
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        marginBottom: '1.25rem', paddingBottom: '0.75rem',
        borderBottom: `1px solid ${T.border}`,
      }}>
        {Icon && <Icon size={20} color={T.accentCyan} />}
        <h2 style={{
          fontSize: '1.25rem', fontWeight: 700,
          color: T.textPrimary, letterSpacing: '0.02em',
          fontFamily: T.fontMono, margin: 0,
        }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

/* ── Animated Counter ───────────────────────────────────────────── */
function useAnimatedNumber(target, duration = 2000) {
  const [val, setVal] = useState(0);
  const raf = useRef(null);
  useEffect(() => {
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * target));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => raf.current && cancelAnimationFrame(raf.current);
  }, [target, duration]);
  return val;
}

/* ══════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ══════════════════════════════════════════════════════════════════ */
export default function ThreatIntelligence() {
  const [cves, setCves] = useState([]);
  const [advisories, setAdvisories] = useState([]);
  const [_timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeActor, setActiveActor] = useState(0);

  // Timeline data from API can augment static TIMELINE_EVENTS in future
  void _timeline;

  useEffect(() => {
    injectKeyframes();

    const fetchAll = async () => {
      setLoading(true);
      const results = await Promise.allSettled([
        fetch(`${API_BASE}/api/threat-intel/quantum-cves`).then(r => r.ok ? r.json() : null),
        fetch(`${API_BASE}/api/threat-intel/advisories`).then(r => r.ok ? r.json() : null),
        fetch(`${API_BASE}/api/threat-intel/quantum-timeline`).then(r => r.ok ? r.json() : null),
      ]);

      if (results[0].status === 'fulfilled' && results[0].value) {
        setCves(Array.isArray(results[0].value) ? results[0].value : results[0].value.cves || []);
      }
      if (results[1].status === 'fulfilled' && results[1].value) {
        setAdvisories(Array.isArray(results[1].value) ? results[1].value : results[1].value.advisories || []);
      }
      if (results[2].status === 'fulfilled' && results[2].value) {
        setTimeline(Array.isArray(results[2].value) ? results[2].value : results[2].value.timeline || []);
      }
      setLoading(false);
    };
    fetchAll();
  }, []);

  const baselineDays = daysUntil('2031-01-01');
  const animatedDays = useAnimatedNumber(baselineDays, 2500);

  /* ── Page styles ─────────────────────────────────────────────── */
  const pageStyle = {
    minHeight: '100vh',
    background: T.bgMain,
    color: T.textPrimary,
    fontFamily: T.fontMono,
    padding: '0 0 4rem',
  };

  const containerStyle = {
    maxWidth: '1200px',
    margin: '0 auto',
    padding: '0 24px',
  };

  return (
    <div style={pageStyle}>
      {/* ── Hero Header ──────────────────────────────────────────── */}
      <div style={{
        position: 'relative', overflow: 'hidden',
        padding: '3rem 24px 2rem',
        background: 'linear-gradient(180deg, rgba(8,145,178,0.08) 0%, transparent 100%)',
        borderBottom: `1px solid ${T.borderCyan}`,
        marginBottom: '2.5rem',
      }}>
        {/* Scan line effect */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: '1px',
          background: 'linear-gradient(90deg, transparent, #0891b2, transparent)',
          animation: 'ti-scanLine 3s ease-in-out infinite',
        }} />

        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            marginBottom: '0.5rem', fontSize: '0.75rem',
            color: T.accentCyan, letterSpacing: '0.15em', textTransform: 'uppercase',
            fontFamily: T.fontMono,
          }}>
            <Shield size={14} />
            <span>QUANTUM THREAT INTELLIGENCE</span>
            <span style={{
              marginLeft: '0.75rem', padding: '2px 8px',
              background: 'rgba(8,145,178,0.15)', borderRadius: '4px',
              border: '1px solid rgba(8,145,178,0.3)',
              fontSize: '0.65rem', animation: 'ti-pulse 2s ease-in-out infinite',
            }}>LIVE</span>
          </div>
          <h1 style={{
            fontSize: '2rem', fontWeight: 800, margin: '0 0 0.5rem',
            color: T.textPrimary, fontFamily: T.fontMono,
            background: 'linear-gradient(135deg, #e5e5e5 0%, #0891b2 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>
            Quantum Threat Dashboard
          </h1>
          <p style={{
            fontSize: '0.85rem', color: T.textSecondary, maxWidth: '700px',
            lineHeight: 1.6, margin: 0,
          }}>
            Real-time intelligence on quantum computing milestones, cryptographic vulnerabilities,
            and threat actors targeting banking infrastructure. Powered by NIST NVD and OSINT feeds.
          </p>
        </div>
      </div>

      <div style={containerStyle}>
        {loading && (
          <div style={{
            textAlign: 'center', padding: '3rem',
            color: T.textMuted, fontFamily: T.fontMono,
          }}>
            <Activity size={24} style={{ animation: 'ti-rotate 1s linear infinite', marginBottom: '1rem' }} />
            <div>Loading threat intelligence feeds...</div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════
            SECTION 1: CRQC COUNTDOWN
            ════════════════════════════════════════════════════════════ */}
        <Section title="CRQC ARRIVAL COUNTDOWN" icon={Clock} delay={0.1}>
          <div style={{
            background: T.bgSurface,
            border: `1px solid ${T.border}`,
            borderRadius: '16px',
            padding: '2.5rem',
            textAlign: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}>
            {/* Background grid pattern */}
            <div style={{
              position: 'absolute', inset: 0, opacity: 0.03,
              backgroundImage: `
                linear-gradient(rgba(8,145,178,1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(8,145,178,1) 1px, transparent 1px)
              `,
              backgroundSize: '40px 40px',
            }} />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{
                fontSize: '0.7rem', letterSpacing: '0.2em', color: T.textMuted,
                textTransform: 'uppercase', marginBottom: '1rem',
              }}>
                Estimated Days Until Cryptographically Relevant Quantum Computer
              </div>

              {/* Big number */}
              <div style={{
                fontSize: '5rem', fontWeight: 900, lineHeight: 1,
                fontFamily: T.fontMono,
                color: T.accentRed,
                animation: 'ti-countGlow 3s ease-in-out infinite',
                marginBottom: '0.5rem',
              }}>
                {animatedDays.toLocaleString()}
              </div>

              <div style={{
                fontSize: '0.8rem', color: T.textSecondary, marginBottom: '2rem',
              }}>
                days remaining (NIST baseline estimate: January 2031)
              </div>

              {/* Scenario bars */}
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '1.5rem', maxWidth: '800px', margin: '0 auto',
              }}>
                {CRQC_SCENARIOS.map((s) => {
                  const days = daysUntil(`${s.year}-01-01`);
                  const years = (days / 365.25).toFixed(1);
                  const pct = Math.min(100, (days / daysUntil('2036-01-01')) * 100);
                  return (
                    <div key={s.label} style={{
                      background: T.bgCard, borderRadius: '12px',
                      padding: '1.25rem', border: `1px solid ${T.border}`,
                      textAlign: 'left',
                    }}>
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                        marginBottom: '0.75rem',
                      }}>
                        <div style={{
                          width: 8, height: 8, borderRadius: '50%',
                          background: s.color, boxShadow: `0 0 8px ${s.color}`,
                        }} />
                        <span style={{
                          fontSize: '0.75rem', fontWeight: 700,
                          color: s.color, letterSpacing: '0.05em',
                          fontFamily: T.fontMono,
                        }}>{s.label.toUpperCase()}</span>
                      </div>
                      <div style={{
                        fontSize: '1.75rem', fontWeight: 800,
                        color: T.textPrimary, fontFamily: T.fontMono,
                      }}>
                        {years} <span style={{ fontSize: '0.8rem', color: T.textMuted }}>years</span>
                      </div>
                      <div style={{
                        fontSize: '0.7rem', color: T.textMuted,
                        marginBottom: '0.75rem',
                      }}>
                        {days.toLocaleString()} days &middot; Target {s.year}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: T.textSecondary, marginBottom: '0.5rem' }}>
                        {s.desc}
                      </div>
                      {/* Progress bar */}
                      <div style={{
                        height: 4, borderRadius: 2,
                        background: 'rgba(255,255,255,0.05)',
                        overflow: 'hidden',
                      }}>
                        <div style={{
                          height: '100%', borderRadius: 2,
                          width: `${100 - pct}%`,
                          background: `linear-gradient(90deg, ${s.color}, ${s.color}88)`,
                          transition: 'width 1s ease-out',
                        }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Warning banner */}
              <div style={{
                marginTop: '1.5rem', padding: '0.75rem 1.25rem',
                background: 'rgba(220,38,38,0.08)',
                border: '1px solid rgba(220,38,38,0.2)',
                borderRadius: '8px', display: 'inline-flex',
                alignItems: 'center', gap: '0.5rem',
                fontSize: '0.75rem', color: '#fca5a5',
                fontFamily: T.fontMono,
              }}>
                <AlertTriangle size={14} color={T.accentRed} />
                "Harvest Now, Decrypt Later" attacks are happening TODAY. Migration cannot wait for CRQC arrival.
              </div>
            </div>
          </div>
        </Section>

        {/* ════════════════════════════════════════════════════════════
            SECTION 2: QUANTUM COMPUTING MILESTONE TIMELINE
            ════════════════════════════════════════════════════════════ */}
        <Section title="QUANTUM COMPUTING MILESTONE TIMELINE" icon={Activity} delay={0.2}>
          <div style={{
            position: 'relative',
            padding: '1rem 0 1rem 3rem',
          }}>
            {/* Vertical line */}
            <div style={{
              position: 'absolute', left: '11px', top: 0, bottom: 0,
              width: '2px',
              background: `linear-gradient(180deg, ${T.accentCyan}, ${T.accentAmber}, ${T.accentRed})`,
            }} />

            {TIMELINE_EVENTS.map((evt, i) => {
              const Icon = evt.icon;
              const dotColor = evt.past ? T.accentCyan : T.accentAmber;
              const isNow = (evt.year === 2026);
              return (
                <div key={i} style={{
                  position: 'relative',
                  marginBottom: '1.5rem',
                  animation: `ti-fadeUp 0.5s ease-out ${0.3 + i * 0.08}s both`,
                }}>
                  {/* Dot on timeline */}
                  <div style={{
                    position: 'absolute', left: '-3rem',
                    top: '0.25rem',
                    width: isNow ? 20 : 16,
                    height: isNow ? 20 : 16,
                    borderRadius: '50%',
                    background: dotColor,
                    border: `2px solid ${T.bgMain}`,
                    boxShadow: `0 0 12px ${dotColor}`,
                    animation: isNow ? 'ti-dotPulse 2s ease-in-out infinite' : 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    marginLeft: isNow ? '-2px' : '0',
                  }} />

                  {/* Event card */}
                  <div style={{
                    background: T.bgSurface,
                    border: `1px solid ${evt.past ? T.borderCyan : 'rgba(217,119,6,0.2)'}`,
                    borderRadius: '10px',
                    padding: '1rem 1.25rem',
                    transition: 'border-color 0.3s, transform 0.2s',
                    cursor: 'default',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = evt.past ? T.accentCyan : T.accentAmber;
                    e.currentTarget.style.transform = 'translateX(4px)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = evt.past ? T.borderCyan : 'rgba(217,119,6,0.2)';
                    e.currentTarget.style.transform = 'translateX(0)';
                  }}
                  >
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '0.75rem',
                      marginBottom: '0.4rem',
                    }}>
                      <Icon size={16} color={evt.past ? T.accentCyan : T.accentAmber} />
                      <span style={{
                        fontSize: '0.65rem', fontWeight: 700,
                        color: evt.past ? T.accentCyan : T.accentAmber,
                        letterSpacing: '0.1em',
                        fontFamily: T.fontMono,
                        padding: '2px 8px',
                        background: evt.past ? 'rgba(8,145,178,0.1)' : 'rgba(217,119,6,0.1)',
                        borderRadius: '4px',
                      }}>
                        {evt.month} {evt.year}
                      </span>
                      {evt.past && (
                        <span style={{
                          fontSize: '0.6rem', color: T.accentGreen,
                          fontFamily: T.fontMono, letterSpacing: '0.05em',
                        }}>COMPLETED</span>
                      )}
                      {!evt.past && (
                        <span style={{
                          fontSize: '0.6rem', color: T.accentAmber,
                          fontFamily: T.fontMono, letterSpacing: '0.05em',
                        }}>UPCOMING</span>
                      )}
                    </div>
                    <div style={{
                      fontSize: '0.95rem', fontWeight: 700,
                      color: T.textPrimary, marginBottom: '0.3rem',
                    }}>
                      {evt.title}
                    </div>
                    <div style={{
                      fontSize: '0.78rem', color: T.textSecondary,
                      lineHeight: 1.5,
                    }}>
                      {evt.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* ════════════════════════════════════════════════════════════
            SECTION 3: LIVE CVE FEED
            ════════════════════════════════════════════════════════════ */}
        <Section title="LIVE CVE FEED — CRYPTO VULNERABILITIES" icon={AlertTriangle} delay={0.3}>
          {cves.length === 0 && !loading ? (
            <div style={{
              background: T.bgSurface, borderRadius: '12px',
              padding: '2rem', textAlign: 'center',
              border: `1px solid ${T.border}`,
              color: T.textMuted, fontSize: '0.85rem',
            }}>
              <Shield size={32} color={T.textMuted} style={{ marginBottom: '0.75rem' }} />
              <div>No CVEs loaded. Backend may be offline or no crypto CVEs found.</div>
              <div style={{ fontSize: '0.75rem', marginTop: '0.5rem' }}>
                Endpoint: GET /api/threat-intel/quantum-cves
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {cves.slice(0, 12).map((cve, i) => {
                const id = cve.cve_id || cve.id || cve.cveId || `CVE-${i}`;
                const desc = cve.description || cve.desc || cve.summary || '';
                const score = cve.cvss_score || cve.cvss || cve.score || 0;
                const published = cve.published || cve.published_date || cve.date || '';
                const isQuantum = cve.quantum_relevant || cve.quantumRelevant ||
                  /quantum|post-quantum|pqc|kyber|dilithium|lattice|shor/i.test(desc);

                return (
                  <div key={id} style={{
                    background: T.bgSurface,
                    border: `1px solid ${T.border}`,
                    borderRadius: '10px',
                    padding: '1rem 1.25rem',
                    display: 'grid',
                    gridTemplateColumns: '140px 1fr auto',
                    gap: '1rem',
                    alignItems: 'start',
                    animation: `ti-fadeUp 0.4s ease-out ${0.3 + i * 0.05}s both`,
                    transition: 'border-color 0.2s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = T.accentCyan}
                  onMouseLeave={e => e.currentTarget.style.borderColor = T.border}
                  >
                    {/* CVE ID + Date */}
                    <div>
                      <a
                        href={`https://nvd.nist.gov/vuln/detail/${id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          color: T.accentCyan, textDecoration: 'none',
                          fontSize: '0.8rem', fontWeight: 700,
                          fontFamily: T.fontMono,
                          display: 'flex', alignItems: 'center', gap: '4px',
                        }}
                      >
                        {id} <ExternalLink size={11} />
                      </a>
                      {published && (
                        <div style={{
                          fontSize: '0.65rem', color: T.textMuted,
                          marginTop: '4px', fontFamily: T.fontMono,
                        }}>
                          {new Date(published).toLocaleDateString('en-IN', {
                            day: '2-digit', month: 'short', year: 'numeric',
                          })}
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <div>
                      <div style={{
                        fontSize: '0.8rem', color: T.textSecondary,
                        lineHeight: 1.5, marginBottom: isQuantum ? '0.5rem' : 0,
                      }}>
                        {desc.length > 200 ? desc.slice(0, 200) + '...' : desc}
                      </div>
                      {isQuantum && (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          padding: '2px 8px', borderRadius: '4px',
                          background: 'rgba(8,145,178,0.12)',
                          border: '1px solid rgba(8,145,178,0.3)',
                          fontSize: '0.6rem', fontWeight: 700,
                          color: T.accentCyan, letterSpacing: '0.08em',
                          fontFamily: T.fontMono,
                        }}>
                          <Zap size={10} /> QUANTUM-RELEVANT
                        </span>
                      )}
                    </div>

                    {/* CVSS Score */}
                    <div style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center',
                      minWidth: '52px',
                    }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.85rem', fontWeight: 800,
                        fontFamily: T.fontMono,
                        color: cvssColor(score),
                        border: `2px solid ${cvssColor(score)}`,
                        background: `${cvssColor(score)}10`,
                      }}>
                        {Number(score).toFixed(1)}
                      </div>
                      <div style={{
                        fontSize: '0.55rem', color: T.textMuted,
                        marginTop: '4px', fontFamily: T.fontMono,
                      }}>CVSS</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        {/* ════════════════════════════════════════════════════════════
            SECTION 4: SECURITY ADVISORIES
            ════════════════════════════════════════════════════════════ */}
        <Section title="SECURITY ADVISORIES — PQC MIGRATION" icon={Shield} delay={0.4}>
          {advisories.length === 0 && !loading ? (
            <div style={{
              background: T.bgSurface, borderRadius: '12px',
              padding: '2rem', textAlign: 'center',
              border: `1px solid ${T.border}`,
              color: T.textMuted, fontSize: '0.85rem',
            }}>
              <Shield size={32} color={T.textMuted} style={{ marginBottom: '0.75rem' }} />
              <div>No advisories loaded. Backend may be offline.</div>
            </div>
          ) : (
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))',
              gap: '1rem',
            }}>
              {advisories.slice(0, 8).map((adv, i) => {
                const sev = adv.severity || adv.level || 'MEDIUM';
                const title = adv.title || adv.name || 'Advisory';
                const desc = adv.description || adv.details || adv.body || '';
                const regulation = adv.regulation || adv.reference || adv.source || '';
                const remediation = adv.remediation || adv.guidance || adv.recommendation || '';
                const sevCol = severityColor(sev);

                return (
                  <div key={i} style={{
                    background: T.bgSurface,
                    border: `1px solid ${T.border}`,
                    borderRadius: '12px',
                    padding: '1.25rem',
                    borderLeft: `3px solid ${sevCol}`,
                    animation: `ti-fadeUp 0.4s ease-out ${0.4 + i * 0.06}s both`,
                    transition: 'border-color 0.2s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = sevCol}
                  onMouseLeave={e => e.currentTarget.style.borderColor = T.border}
                  >
                    {/* Severity badge */}
                    <div style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      marginBottom: '0.75rem',
                    }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: '4px',
                        fontSize: '0.65rem', fontWeight: 800,
                        letterSpacing: '0.1em',
                        color: '#fff',
                        background: sevCol,
                        fontFamily: T.fontMono,
                      }}>
                        {sev.toUpperCase()}
                      </span>
                      {regulation && (
                        <span style={{
                          fontSize: '0.65rem', color: T.textMuted,
                          fontFamily: T.fontMono,
                        }}>
                          {regulation}
                        </span>
                      )}
                    </div>

                    <div style={{
                      fontSize: '0.9rem', fontWeight: 700,
                      color: T.textPrimary, marginBottom: '0.5rem',
                    }}>
                      {title}
                    </div>

                    <div style={{
                      fontSize: '0.78rem', color: T.textSecondary,
                      lineHeight: 1.5, marginBottom: remediation ? '0.75rem' : 0,
                    }}>
                      {desc.length > 180 ? desc.slice(0, 180) + '...' : desc}
                    </div>

                    {remediation && (
                      <div style={{
                        padding: '0.6rem 0.75rem',
                        background: 'rgba(8,145,178,0.06)',
                        border: `1px solid ${T.borderCyan}`,
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        color: T.accentCyan,
                        lineHeight: 1.5,
                      }}>
                        <span style={{ fontWeight: 700, marginRight: '0.4rem' }}>Remediation:</span>
                        {remediation.length > 150 ? remediation.slice(0, 150) + '...' : remediation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        {/* ════════════════════════════════════════════════════════════
            SECTION 5: THREAT ACTOR PROFILES
            ════════════════════════════════════════════════════════════ */}
        <Section title="THREAT ACTOR PROFILES — BANKING CRYPTO TARGETING" icon={Target} delay={0.5}>
          {/* Actor tabs */}
          <div style={{
            display: 'flex', gap: '0.5rem', marginBottom: '1.25rem',
            flexWrap: 'wrap',
          }}>
            {THREAT_ACTORS.map((actor, i) => (
              <button
                key={actor.name}
                onClick={() => setActiveActor(i)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '8px',
                  border: `1px solid ${i === activeActor ? actor.color : T.border}`,
                  background: i === activeActor ? `${actor.color}15` : 'transparent',
                  color: i === activeActor ? actor.color : T.textSecondary,
                  cursor: 'pointer',
                  fontFamily: T.fontMono,
                  fontSize: '0.78rem',
                  fontWeight: i === activeActor ? 700 : 500,
                  transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', gap: '0.4rem',
                }}
              >
                <actor.icon size={14} />
                {actor.name}
              </button>
            ))}
          </div>

          {/* Active actor detail */}
          {(() => {
            const actor = THREAT_ACTORS[activeActor];
            const Icon = actor.icon;
            return (
              <div style={{
                background: T.bgSurface,
                border: `1px solid ${T.border}`,
                borderRadius: '14px',
                overflow: 'hidden',
                animation: 'ti-fadeUp 0.3s ease-out both',
              }}>
                {/* Header bar */}
                <div style={{
                  padding: '1.25rem 1.5rem',
                  background: `linear-gradient(135deg, ${actor.color}10, transparent)`,
                  borderBottom: `1px solid ${T.border}`,
                  display: 'flex', alignItems: 'center', gap: '1rem',
                }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: '12px',
                    background: `${actor.color}18`,
                    border: `1px solid ${actor.color}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Icon size={24} color={actor.color} />
                  </div>
                  <div>
                    <div style={{
                      fontSize: '1.15rem', fontWeight: 800,
                      color: T.textPrimary, fontFamily: T.fontMono,
                    }}>
                      {actor.name}
                    </div>
                    <div style={{
                      fontSize: '0.72rem', color: T.textMuted,
                      fontFamily: T.fontMono, letterSpacing: '0.05em',
                    }}>
                      Origin: {actor.origin}
                    </div>
                  </div>
                  <div style={{
                    marginLeft: 'auto', padding: '4px 12px',
                    borderRadius: '6px',
                    background: `${actor.color}18`,
                    border: `1px solid ${actor.color}40`,
                    fontSize: '0.65rem', fontWeight: 700,
                    color: actor.color,
                    fontFamily: T.fontMono,
                    letterSpacing: '0.08em',
                  }}>
                    ACTIVE THREAT
                  </div>
                </div>

                {/* Content grid */}
                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr',
                  gap: '1.5rem', padding: '1.5rem',
                }}>
                  {/* Target Sectors */}
                  <div>
                    <div style={{
                      fontSize: '0.7rem', fontWeight: 700, color: T.textMuted,
                      letterSpacing: '0.12em', marginBottom: '0.6rem',
                      fontFamily: T.fontMono,
                    }}>TARGET SECTORS</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {actor.targets.map((t, j) => (
                        <div key={j} style={{
                          display: 'flex', alignItems: 'center', gap: '0.5rem',
                          fontSize: '0.8rem', color: T.textSecondary,
                        }}>
                          <ChevronRight size={12} color={actor.color} />
                          {t}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* TTPs */}
                  <div>
                    <div style={{
                      fontSize: '0.7rem', fontWeight: 700, color: T.textMuted,
                      letterSpacing: '0.12em', marginBottom: '0.6rem',
                      fontFamily: T.fontMono,
                    }}>TACTICS, TECHNIQUES & PROCEDURES</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {actor.ttps.map((ttp, j) => (
                        <div key={j} style={{
                          display: 'flex', alignItems: 'center', gap: '0.5rem',
                          fontSize: '0.78rem', color: T.textSecondary,
                        }}>
                          <div style={{
                            width: 5, height: 5, borderRadius: '50%',
                            background: actor.color, flexShrink: 0,
                          }} />
                          {ttp}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quantum Relevance - full width */}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{
                      fontSize: '0.7rem', fontWeight: 700, color: T.textMuted,
                      letterSpacing: '0.12em', marginBottom: '0.6rem',
                      fontFamily: T.fontMono,
                    }}>QUANTUM THREAT RELEVANCE</div>
                    <div style={{
                      padding: '0.75rem 1rem',
                      background: `${actor.color}08`,
                      border: `1px solid ${actor.color}25`,
                      borderRadius: '8px',
                      fontSize: '0.8rem', color: T.textSecondary,
                      lineHeight: 1.6,
                    }}>
                      {actor.quantumRelevance}
                    </div>
                  </div>

                  {/* Known Campaigns - full width */}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{
                      fontSize: '0.7rem', fontWeight: 700, color: T.textMuted,
                      letterSpacing: '0.12em', marginBottom: '0.6rem',
                      fontFamily: T.fontMono,
                    }}>KNOWN CAMPAIGNS</div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {actor.campaigns.map((c, j) => (
                        <span key={j} style={{
                          padding: '4px 10px', borderRadius: '6px',
                          background: T.bgCard,
                          border: `1px solid ${T.border}`,
                          fontSize: '0.72rem', color: T.textSecondary,
                          fontFamily: T.fontMono,
                        }}>
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </Section>

        {/* ── Footer ─────────────────────────────────────────────── */}
        <div style={{
          textAlign: 'center', padding: '2rem 0',
          borderTop: `1px solid ${T.border}`,
          fontSize: '0.7rem', color: T.textMuted,
          fontFamily: T.fontMono,
        }}>
          Intelligence feeds updated from NIST NVD, CISA KEV, and OSINT sources.
          <br />
          CryptoPulse Quantum Threat Intelligence &middot; Classification: UNCLASSIFIED // FOR OFFICIAL USE ONLY
        </div>
      </div>
    </div>
  );
}
