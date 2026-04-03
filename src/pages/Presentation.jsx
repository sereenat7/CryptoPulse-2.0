import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef, useCallback } from 'react';

/* ═══════════════════════════════════════════════════════════════
   CryptoPulse — Hackathon Presentation Deck
   PNB Cybersecurity Hackathon 2025-26
   Keyboard: Left/Right arrows, F = fullscreen, Escape = exit
   ═══════════════════════════════════════════════════════════════ */

// ── Inject CSS animations once ──────────────────────────────────
const STYLE_ID = 'pres-keyframes';
function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    @keyframes pres-fadeUp {
      from { opacity: 0; transform: translateY(40px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pres-fadeIn {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes pres-scaleIn {
      from { opacity: 0; transform: scale(0.92); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes pres-slideLeft {
      from { opacity: 0; transform: translateX(60px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes pres-slideRight {
      from { opacity: 0; transform: translateX(-60px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes pres-glow {
      0%, 100% { text-shadow: 0 0 20px rgba(0, 220, 255, 0.3); }
      50%      { text-shadow: 0 0 40px rgba(0, 220, 255, 0.6), 0 0 80px rgba(0, 220, 255, 0.2); }
    }
    @keyframes pres-pulse {
      0%, 100% { opacity: 1; }
      50%      { opacity: 0.5; }
    }
    @keyframes pres-countGlow {
      0%, 100% { text-shadow: 0 0 10px rgba(239, 68, 68, 0.4); }
      50%      { text-shadow: 0 0 30px rgba(239, 68, 68, 0.8), 0 0 60px rgba(239, 68, 68, 0.3); }
    }
    @keyframes pres-shimmer {
      0%   { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    @keyframes pres-borderPulse {
      0%, 100% { border-color: rgba(0, 220, 255, 0.2); }
      50%      { border-color: rgba(0, 220, 255, 0.5); }
    }
    @keyframes pres-float {
      0%, 100% { transform: translateY(0px); }
      50%      { transform: translateY(-6px); }
    }
    @keyframes pres-scanLine {
      0%   { left: -30%; }
      100% { left: 130%; }
    }
    @keyframes pres-rotate {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
    @keyframes pres-typewriter {
      from { width: 0; }
      to   { width: 100%; }
    }
    @keyframes pres-gridPulse {
      0%, 100% { opacity: 0.03; }
      50%      { opacity: 0.07; }
    }
    .pres-slide-enter { animation: pres-scaleIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    .pres-card-hover:hover {
      transform: translateY(-2px) !important;
      border-color: rgba(0, 220, 255, 0.4) !important;
      box-shadow: 0 8px 32px rgba(0, 220, 255, 0.1) !important;
    }
    .pres-btn-hover:hover {
      background: rgba(0, 220, 255, 0.2) !important;
      transform: scale(1.02);
    }
    .pres-nav-dot:hover {
      transform: scale(1.4) !important;
      background: rgba(0, 220, 255, 0.6) !important;
    }
  `;
  document.head.appendChild(el);
}

// ── Countdown to quantum threat ─────────────────────────────────
function daysUntilQ() {
  const target = new Date('2033-01-01');
  return Math.max(0, Math.ceil((target - new Date()) / 86400000));
}

// ── Animated counter ─────────────────────────────────────────────
function AnimCounter({ end, duration = 1800, suffix = '', prefix = '' }) {
  const [val, setVal] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * end));
      if (p < 1) ref.current = requestAnimationFrame(tick);
    };
    ref.current = requestAnimationFrame(tick);
    return () => ref.current && cancelAnimationFrame(ref.current);
  }, [end, duration]);
  return <span>{prefix}{val.toLocaleString()}{suffix}</span>;
}

// ── Theme constants ──────────────────────────────────────────────
const C = {
  bg: '#060a13',
  bgCard: 'rgba(13, 17, 27, 0.85)',
  cyan: '#00dcff',
  cyanDim: 'rgba(0, 220, 255, 0.15)',
  cyanGlow: 'rgba(0, 220, 255, 0.3)',
  green: '#00ff94',
  greenDim: 'rgba(0, 255, 148, 0.12)',
  red: '#ef4444',
  redDim: 'rgba(239, 68, 68, 0.12)',
  amber: '#f59e0b',
  amberDim: 'rgba(245, 158, 11, 0.12)',
  purple: '#a78bfa',
  purpleDim: 'rgba(167, 139, 250, 0.12)',
  text: '#f0f6fc',
  textSec: '#8b949e',
  textMuted: '#484f58',
  border: 'rgba(0, 220, 255, 0.1)',
  mono: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
  sans: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
};

// ── Decorative grid background ───────────────────────────────────
function GridBg() {
  return (
    <div style={{
      position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0,
    }}>
      {/* Grid pattern */}
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage: `linear-gradient(${C.border} 1px, transparent 1px), linear-gradient(90deg, ${C.border} 1px, transparent 1px)`,
        backgroundSize: '60px 60px',
        animation: 'pres-gridPulse 4s ease-in-out infinite',
      }} />
      {/* Radial glow */}
      <div style={{
        position: 'absolute', top: '-20%', left: '50%', transform: 'translateX(-50%)',
        width: '120%', height: '60%',
        background: 'radial-gradient(ellipse, rgba(0, 220, 255, 0.06) 0%, transparent 70%)',
      }} />
      {/* Bottom glow */}
      <div style={{
        position: 'absolute', bottom: '-10%', left: '50%', transform: 'translateX(-50%)',
        width: '80%', height: '40%',
        background: 'radial-gradient(ellipse, rgba(0, 220, 255, 0.04) 0%, transparent 70%)',
      }} />
    </div>
  );
}

// ── Badge component ──────────────────────────────────────────────
function Badge({ children, color = C.cyan, bg }) {
  return (
    <span style={{
      display: 'inline-block', padding: '4px 14px', borderRadius: '20px',
      fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
      color, background: bg || (color === C.cyan ? C.cyanDim : color === C.green ? C.greenDim : color === C.red ? C.redDim : C.amberDim),
      border: `1px solid ${color}33`,
    }}>{children}</span>
  );
}

// ── Capability card ──────────────────────────────────────────────
function CapCard({ icon, title, desc, accent = C.cyan, delay = 0 }) {
  return (
    <div className="pres-card-hover" style={{
      background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: '16px',
      padding: '1.5rem', transition: 'all 0.3s ease',
      animation: `pres-fadeUp 0.6s ${delay}s both`,
      backdropFilter: 'blur(12px)',
    }}>
      <div style={{
        width: '44px', height: '44px', borderRadius: '12px',
        background: `${accent}15`, border: `1px solid ${accent}33`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.3rem', marginBottom: '0.75rem',
      }}>{icon}</div>
      <div style={{ fontWeight: 700, color: C.text, fontSize: '0.95rem', marginBottom: '0.35rem' }}>{title}</div>
      <div style={{ color: C.textSec, fontSize: '0.8rem', lineHeight: 1.5 }}>{desc}</div>
    </div>
  );
}

// ── Stat box ─────────────────────────────────────────────────────
function StatBox({ value, label, color = C.cyan, large, delay = 0 }) {
  return (
    <div style={{
      background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: '14px',
      padding: large ? '2rem 1.5rem' : '1.25rem 1rem', textAlign: 'center',
      backdropFilter: 'blur(12px)',
      animation: `pres-fadeUp 0.5s ${delay}s both`,
    }}>
      <div style={{
        fontSize: large ? '3rem' : '2rem', fontWeight: 800, color,
        fontFamily: C.mono, lineHeight: 1,
      }}>{value}</div>
      <div style={{ color: C.textSec, fontSize: large ? '0.85rem' : '0.75rem', marginTop: '0.5rem', lineHeight: 1.3 }}>{label}</div>
    </div>
  );
}

// ── Flow step for architecture ───────────────────────────────────
function FlowStep({ num, label, tech, color = C.cyan, delay = 0 }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '1rem',
      animation: `pres-slideLeft 0.5s ${delay}s both`,
    }}>
      <div style={{
        width: '40px', height: '40px', borderRadius: '50%',
        background: `${color}20`, border: `2px solid ${color}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 800, fontSize: '0.85rem', color, fontFamily: C.mono,
        flexShrink: 0,
      }}>{num}</div>
      <div>
        <div style={{ fontWeight: 700, color: C.text, fontSize: '0.95rem' }}>{label}</div>
        <div style={{ color: C.textMuted, fontSize: '0.75rem', fontFamily: C.mono }}>{tech}</div>
      </div>
    </div>
  );
}


/* ═══════════════════════════════════════════════════════════════
   SLIDE DEFINITIONS
   ═══════════════════════════════════════════════════════════════ */

function SlideTitle() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center', position: 'relative', zIndex: 1 }}>
      {/* PNB branding bar */}
      <div style={{
        animation: 'pres-fadeIn 0.8s both',
        marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '1rem',
      }}>
        <Badge color={C.amber}>PNB Cybersecurity Hackathon 2025-26</Badge>
      </div>

      {/* Main title */}
      <h1 style={{
        fontSize: 'clamp(2.5rem, 5.5vw, 4.5rem)', fontWeight: 900,
        background: `linear-gradient(135deg, ${C.cyan}, #00ff94, ${C.cyan})`,
        backgroundSize: '200% auto',
        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
        animation: 'pres-fadeUp 0.8s 0.2s both, pres-shimmer 4s linear infinite',
        lineHeight: 1.1, marginBottom: '0.75rem',
        fontFamily: C.sans, letterSpacing: '-0.02em',
      }}>
        CryptoPulse
      </h1>

      <p style={{
        fontSize: 'clamp(1rem, 2.2vw, 1.6rem)', color: C.textSec, fontWeight: 300,
        animation: 'pres-fadeUp 0.8s 0.4s both', maxWidth: '700px', lineHeight: 1.4,
      }}>
        Quantum-Ready Cybersecurity<br />for Future-Safe Banking
      </p>

      {/* Decorative separator */}
      <div style={{
        width: '80px', height: '3px', borderRadius: '2px', margin: '2rem 0',
        background: `linear-gradient(90deg, transparent, ${C.cyan}, transparent)`,
        animation: 'pres-fadeIn 0.8s 0.6s both',
      }} />

      {/* Sub-badges */}
      <div style={{
        display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center',
        animation: 'pres-fadeUp 0.8s 0.8s both',
      }}>
        <Badge color={C.green}>Real-Time TLS Scanning</Badge>
        <Badge color={C.purple} bg={C.purpleDim}>AI-Powered Risk Scoring</Badge>
        <Badge color={C.cyan}>CBOM Generation</Badge>
      </div>

      {/* Team tagline */}
      <div style={{
        marginTop: '3rem', color: C.textMuted, fontSize: '0.85rem',
        animation: 'pres-fadeIn 1s 1.2s both', fontFamily: C.mono,
      }}>
        Securing India's Financial Infrastructure Against the Quantum Threat
      </div>
    </div>
  );
}

function SlideProblem() {
  const days = daysUntilQ();
  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.red} bg={C.redDim}>The Quantum Threat</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.8rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '1.5rem', lineHeight: 1.2,
      }}>
        India's Banks Are<br />
        <span style={{ color: C.red }}>Quantum-Vulnerable</span>
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <StatBox value={<AnimCounter end={days} suffix=" days" />} label="Until Quantum Computers Break RSA-2048" color={C.red} delay={0.2} />
        <StatBox value="72%" label="of Indian banks still use quantum-vulnerable TLS configurations" color={C.amber} delay={0.3} />
        <StatBox value="HNDL" label="'Harvest Now, Decrypt Later' attacks are happening TODAY" color={C.red} delay={0.4} />
      </div>

      <div style={{
        animation: 'pres-fadeUp 0.5s 0.6s both',
        display: 'flex', flexDirection: 'column', gap: '0.75rem',
      }}>
        {[
          { icon: '\u26a0\ufe0f', text: 'Nation-state actors are harvesting encrypted banking data NOW, to decrypt with future quantum computers' },
          { icon: '\ud83c\udfdb\ufe0f', text: 'RBI has no quantum-readiness framework yet -- banks are flying blind' },
          { icon: '\ud83d\udcc9', text: 'A single quantum breach could compromise the entire Indian financial ecosystem' },
        ].map((item, i) => (
          <div key={i} style={{
            display: 'flex', gap: '0.75rem', alignItems: 'flex-start',
            padding: '0.75rem 1rem', borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.12)',
            animation: `pres-slideLeft 0.5s ${0.7 + i * 0.1}s both`,
          }}>
            <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{item.icon}</span>
            <span style={{ color: C.textSec, fontSize: '0.9rem', lineHeight: 1.5 }}>{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideSolution() {
  const capabilities = [
    { icon: '\ud83d\udd0d', title: 'Real-Time TLS Scanning', desc: 'Live cryptographic handshake analysis -- no simulation, no cached data. Actual cipher suite negotiation.', accent: C.cyan },
    { icon: '\ud83d\udcca', title: '6-Layer QMS Scoring', desc: 'Quantum Migration Score based on NIST SP 800-131A, ETSI QSC, and RBI research standards.', accent: C.green },
    { icon: '\ud83d\udcdc', title: 'CycloneDX CBOM', desc: 'Auto-generated Cryptographic Bill of Materials (CBOM) in CycloneDX 1.6 standard format.', accent: C.purple },
    { icon: '\ud83c\udf10', title: 'Ecosystem Risk Mapping', desc: 'Discover vendor dependencies, certificate chains, and interconnected risk across the banking ecosystem.', accent: C.amber },
    { icon: '\ud83d\udee3\ufe0f', title: 'PQC Migration Roadmap', desc: 'Actionable migration path: cipher priority, timeline, cost estimation, and compliance mapping.', accent: C.cyan },
  ];

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.green}>Our Solution</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '0.35rem', lineHeight: 1.2,
      }}>
        CryptoPulse: <span style={{ color: C.cyan }}>5 Core Capabilities</span>
      </h2>
      <p style={{ color: C.textSec, fontSize: '0.95rem', animation: 'pres-fadeUp 0.5s 0.15s both', marginBottom: '1.5rem' }}>
        End-to-end quantum readiness assessment for Indian banking infrastructure
      </p>

      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem',
      }}>
        {capabilities.map((c, i) => (
          <CapCard key={i} {...c} delay={0.2 + i * 0.08} />
        ))}
      </div>
    </div>
  );
}

function SlideInnovation() {
  const innovations = [
    { icon: '\ud83e\udde0', title: 'AI/ML Quantum Risk Prediction', desc: 'Machine learning model trained on NIST NVD data to predict quantum vulnerability timelines per cipher suite', color: C.purple },
    { icon: '\u26d3\ufe0f', title: 'Blockchain CBOM Attestation', desc: 'Merkle tree integrity proofs for every CBOM -- tamper-evident, auditable, and court-admissible', color: C.green },
    { icon: '\ud83d\udd10', title: 'PQC Config Generator', desc: 'One-click server configuration for ML-KEM, ML-DSA (FIPS 203/204) -- Apache, Nginx, IIS ready', color: C.cyan },
    { icon: '\ud83d\udee1\ufe0f', title: 'NIST NVD Threat Intelligence', desc: 'Real-time CVE correlation with cryptographic inventory -- know which vulnerabilities affect YOUR stack', color: C.red },
    { icon: '\ud83d\udd17', title: 'SBOM + CBOM Correlation', desc: 'Industry-first: correlate software dependencies (SBOM) with cryptographic usage (CBOM) for complete visibility', color: C.amber },
  ];

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.purple} bg={C.purpleDim}>Innovation Stack</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '0.35rem', lineHeight: 1.2,
      }}>
        What Makes CryptoPulse <span style={{ color: C.purple }}>Different</span>
      </h2>
      <p style={{ color: C.textSec, fontSize: '0.95rem', animation: 'pres-fadeUp 0.5s 0.15s both', marginBottom: '1.5rem' }}>
        Five breakthrough innovations that no other solution offers
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {innovations.map((item, i) => (
          <div key={i} className="pres-card-hover" style={{
            display: 'flex', gap: '1rem', alignItems: 'center',
            padding: '1rem 1.25rem', borderRadius: '12px',
            background: C.bgCard, border: `1px solid ${C.border}`,
            animation: `pres-slideLeft 0.5s ${0.2 + i * 0.08}s both`,
            transition: 'all 0.3s ease',
            backdropFilter: 'blur(12px)',
          }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: '10px',
              background: `${item.color}15`, border: `1px solid ${item.color}33`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.2rem', flexShrink: 0,
            }}>{item.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, color: C.text, fontSize: '0.95rem' }}>{item.title}</div>
              <div style={{ color: C.textSec, fontSize: '0.78rem', lineHeight: 1.4, marginTop: '0.15rem' }}>{item.desc}</div>
            </div>
            <div style={{
              width: '8px', height: '8px', borderRadius: '50%',
              background: item.color, flexShrink: 0,
              boxShadow: `0 0 8px ${item.color}`,
            }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideDemo() {
  const navigate = useNavigate();
  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '1rem' }}>
        <Badge color={C.green}>Live Demonstration</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '0.5rem', lineHeight: 1.2,
      }}>
        See CryptoPulse <span style={{ color: C.cyan }}>In Action</span>
      </h2>
      <p style={{
        color: C.textSec, fontSize: '1.05rem', animation: 'pres-fadeUp 0.5s 0.2s both',
        marginBottom: '2.5rem', maxWidth: '500px',
      }}>
        Real-time quantum vulnerability scan of Punjab National Bank's infrastructure
      </p>

      {/* Big scan button */}
      <button
        onClick={() => navigate('/enterprise')}
        className="pres-btn-hover"
        style={{
          padding: '1.25rem 3rem', borderRadius: '16px', cursor: 'pointer',
          background: `linear-gradient(135deg, ${C.cyan}22, ${C.cyan}11)`,
          border: `2px solid ${C.cyan}55`,
          color: C.cyan, fontSize: '1.3rem', fontWeight: 700,
          fontFamily: C.mono, letterSpacing: '0.02em',
          animation: 'pres-fadeUp 0.6s 0.3s both, pres-borderPulse 2s ease-in-out infinite',
          transition: 'all 0.3s ease',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
        }}
      >
        <span style={{ fontSize: '1.5rem' }}>{'\u25b6'}</span>
        Launch Live Scan
      </button>

      <div style={{
        marginTop: '1rem', color: C.textMuted, fontSize: '0.8rem', fontFamily: C.mono,
        animation: 'pres-fadeIn 0.5s 0.5s both',
      }}>
        Target: pnb.bank.in
      </div>

      {/* Demo flow visualization */}
      <div style={{
        marginTop: '3rem', display: 'flex', gap: '0.5rem', alignItems: 'center',
        flexWrap: 'wrap', justifyContent: 'center',
        animation: 'pres-fadeUp 0.6s 0.6s both',
      }}>
        {['DNS Resolve', '\u2192', 'TLS Handshake', '\u2192', 'Cipher Analysis', '\u2192', 'QMS Score', '\u2192', 'CBOM Export'].map((step, i) => (
          step === '\u2192' ? (
            <span key={i} style={{ color: C.textMuted, fontSize: '1.1rem' }}>{step}</span>
          ) : (
            <div key={i} style={{
              padding: '0.5rem 1rem', borderRadius: '8px',
              background: C.bgCard, border: `1px solid ${C.border}`,
              color: C.textSec, fontSize: '0.75rem', fontFamily: C.mono,
            }}>{step}</div>
          )
        ))}
      </div>
    </div>
  );
}

function SlideArchitecture() {
  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge>System Architecture</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '1.5rem', lineHeight: 1.2,
      }}>
        Built for <span style={{ color: C.cyan }}>Scale & Security</span>
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
        {/* Left: Tech stack */}
        <div style={{ animation: 'pres-slideRight 0.6s 0.2s both' }}>
          <div style={{ color: C.textMuted, fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '1rem' }}>
            Technology Stack
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {[
              { layer: 'Frontend', tech: 'React 18 + Vite + Recharts', color: C.cyan },
              { layer: 'API Gateway', tech: 'FastAPI (Python 3.11)', color: C.green },
              { layer: 'Task Queue', tech: 'Celery + Redis', color: C.amber },
              { layer: 'TLS Engine', tech: 'sslyze + OpenSSL 3.x', color: C.purple },
              { layer: 'ML Pipeline', tech: 'scikit-learn + NIST NVD', color: C.red },
              { layer: 'Blockchain', tech: 'Merkle Tree (SHA-256)', color: C.green },
              { layer: 'Standards', tech: 'CycloneDX 1.6 + NIST PQC', color: C.cyan },
            ].map((item, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                padding: '0.6rem 0.9rem', borderRadius: '8px',
                background: C.bgCard, border: `1px solid ${C.border}`,
                animation: `pres-fadeUp 0.4s ${0.3 + i * 0.06}s both`,
              }}>
                <div style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: item.color, boxShadow: `0 0 6px ${item.color}`,
                  flexShrink: 0,
                }} />
                <div style={{ flex: 1 }}>
                  <span style={{ color: C.text, fontSize: '0.8rem', fontWeight: 600 }}>{item.layer}</span>
                  <span style={{ color: C.textMuted, fontSize: '0.75rem', fontFamily: C.mono, marginLeft: '0.5rem' }}>{item.tech}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Scan pipeline */}
        <div style={{ animation: 'pres-slideLeft 0.6s 0.3s both' }}>
          <div style={{ color: C.textMuted, fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '1rem' }}>
            Scan Pipeline
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <FlowStep num="1" label="Target Resolution" tech="DNS + CDN Detection" delay={0.3} />
            <FlowStep num="2" label="TLS Handshake" tech="sslyze deep scan" color={C.green} delay={0.4} />
            <FlowStep num="3" label="Cipher Analysis" tech="NIST classification" color={C.purple} delay={0.5} />
            <FlowStep num="4" label="QMS Computation" tech="6-layer scoring" color={C.amber} delay={0.6} />
            <FlowStep num="5" label="CBOM Generation" tech="CycloneDX 1.6" color={C.green} delay={0.7} />
            <FlowStep num="6" label="Risk Assessment" tech="ML + NVD correlation" color={C.red} delay={0.8} />
            <FlowStep num="7" label="Report & Attest" tech="Blockchain hash" delay={0.9} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SlideRegulatory() {
  const frameworks = [
    { code: 'RBI-CSF', name: 'RBI Cyber Security Framework', status: 'Mapped', desc: 'Encryption mandates for financial data at rest & in transit', color: C.green },
    { code: 'NIST PQC', name: 'FIPS 203/204 (ML-KEM, ML-DSA)', status: 'Aligned', desc: 'Post-quantum migration guidance and algorithm readiness', color: C.green },
    { code: 'CERT-In', name: 'CERT-In Directions 2022', status: 'Mapped', desc: 'Incident response, crypto audit, and reporting requirements', color: C.green },
    { code: 'NQM', name: 'India National Quantum Mission', status: 'Aligned', desc: 'INR 6,003 Cr initiative -- CryptoPulse enables quantum readiness assessment', color: C.cyan },
    { code: 'PCI-DSS 4', name: 'PCI DSS v4.0', status: 'Mapped', desc: 'TLS 1.2+ mandatory, cipher suite restrictions for payment data', color: C.green },
    { code: 'DPDP', name: 'Digital Personal Data Protection 2023', status: 'Mapped', desc: 'Encryption obligations for significant data fiduciaries', color: C.green },
    { code: 'ISO 27001', name: 'ISO 27001:2022 (A.8.24)', status: 'Mapped', desc: 'Cryptographic controls and key management requirements', color: C.green },
  ];

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.green}>Regulatory Compliance</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '0.35rem', lineHeight: 1.2,
      }}>
        Compliance-First <span style={{ color: C.green }}>by Design</span>
      </h2>
      <p style={{ color: C.textSec, fontSize: '0.95rem', animation: 'pres-fadeUp 0.5s 0.15s both', marginBottom: '1.5rem' }}>
        Every scan maps findings against 7 Indian and international regulatory frameworks
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {frameworks.map((fw, i) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            padding: '0.7rem 1rem', borderRadius: '10px',
            background: C.bgCard, border: `1px solid ${C.border}`,
            animation: `pres-slideLeft 0.4s ${0.2 + i * 0.06}s both`,
          }}>
            <div style={{
              width: '10px', height: '10px', borderRadius: '50%',
              background: fw.color, boxShadow: `0 0 8px ${fw.color}`,
              flexShrink: 0,
            }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, color: C.text, fontSize: '0.85rem' }}>{fw.name}</span>
                <span style={{
                  color: C.textMuted, fontSize: '0.65rem', fontFamily: C.mono,
                  padding: '1px 6px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px',
                }}>{fw.code}</span>
              </div>
              <div style={{ color: C.textSec, fontSize: '0.75rem', marginTop: '0.1rem' }}>{fw.desc}</div>
            </div>
            <span style={{
              padding: '3px 10px', borderRadius: '10px', fontSize: '0.65rem', fontWeight: 700,
              color: fw.color, background: `${fw.color}15`, border: `1px solid ${fw.color}33`,
              flexShrink: 0, textTransform: 'uppercase', letterSpacing: '0.05em',
            }}>{fw.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideResults() {
  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.amber} bg={C.amberDim}>Key Findings</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '0.35rem', lineHeight: 1.2,
      }}>
        Scanning <span style={{ color: C.amber }}>India's Banking Sector</span>
      </h2>
      <p style={{ color: C.textSec, fontSize: '0.95rem', animation: 'pres-fadeUp 0.5s 0.15s both', marginBottom: '1.5rem' }}>
        Aggregated findings from scanning 20 major Indian banks
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <StatBox value={<AnimCounter end={20} />} label="Banks Scanned" color={C.cyan} large delay={0.2} />
        <StatBox value={<AnimCounter end={72} suffix="%" />} label="Quantum Vulnerable" color={C.red} large delay={0.3} />
        <StatBox value={<AnimCounter end={45} suffix="%" />} label="Still on TLS 1.2 Only" color={C.amber} large delay={0.4} />
        <StatBox value={<AnimCounter end={8} suffix="%" />} label="PQC-Ready (Hybrid)" color={C.green} large delay={0.5} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        {/* Critical findings */}
        <div style={{
          padding: '1.25rem', borderRadius: '12px',
          background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.15)',
          animation: 'pres-fadeUp 0.5s 0.5s both',
        }}>
          <div style={{ color: C.red, fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
            Critical Findings
          </div>
          {[
            'RSA-2048 key exchange dominant (quantum-breakable)',
            'Weak CBC cipher suites still negotiated',
            'No HSTS preload on 40% of banks',
            'Certificate chain depth issues detected',
          ].map((f, i) => (
            <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem', alignItems: 'flex-start' }}>
              <span style={{ color: C.red, fontSize: '0.75rem', flexShrink: 0, marginTop: '2px' }}>{'\u2716'}</span>
              <span style={{ color: C.textSec, fontSize: '0.8rem', lineHeight: 1.4 }}>{f}</span>
            </div>
          ))}
        </div>

        {/* Positive findings */}
        <div style={{
          padding: '1.25rem', borderRadius: '12px',
          background: 'rgba(0, 255, 148, 0.04)', border: '1px solid rgba(0, 255, 148, 0.12)',
          animation: 'pres-fadeUp 0.5s 0.6s both',
        }}>
          <div style={{ color: C.green, fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
            Positive Signals
          </div>
          {[
            'TLS 1.3 adoption rising (55% support it)',
            'ECDHE key exchange growing',
            'AES-256-GCM widely supported',
            'Forward secrecy enabled on most endpoints',
          ].map((f, i) => (
            <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem', alignItems: 'flex-start' }}>
              <span style={{ color: C.green, fontSize: '0.75rem', flexShrink: 0, marginTop: '2px' }}>{'\u2714'}</span>
              <span style={{ color: C.textSec, fontSize: '0.8rem', lineHeight: 1.4 }}>{f}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SlideTeam() {
  const roadmap = [
    { phase: 'Q1 2026', title: 'Production Launch', desc: 'Deploy for PNB internal infrastructure audit', color: C.cyan },
    { phase: 'Q2 2026', title: 'Multi-Bank Expansion', desc: 'Onboard 10 PSU banks with RBI pilot program', color: C.green },
    { phase: 'Q3 2026', title: 'API Marketplace', desc: 'Launch CryptoPulse API for fintech ecosystem integration', color: C.purple },
    { phase: 'Q4 2026', title: 'Continuous Monitoring', desc: 'Real-time quantum threat intelligence feed + automated alerting', color: C.amber },
    { phase: '2027+', title: 'PQC Migration Engine', desc: 'Automated PQC deployment with hybrid certificate management', color: C.red },
  ];

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ animation: 'pres-fadeUp 0.5s both', marginBottom: '0.5rem' }}>
        <Badge color={C.cyan}>Vision & Roadmap</Badge>
      </div>
      <h2 style={{
        fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)', fontWeight: 800, color: C.text,
        animation: 'pres-fadeUp 0.6s 0.1s both', marginBottom: '1.5rem', lineHeight: 1.2,
      }}>
        Building the <span style={{ color: C.cyan }}>Future of Secure Banking</span>
      </h2>

      {/* Roadmap timeline */}
      <div style={{ position: 'relative', paddingLeft: '2rem', marginBottom: '2.5rem' }}>
        {/* Vertical line */}
        <div style={{
          position: 'absolute', left: '11px', top: '8px', bottom: '8px', width: '2px',
          background: `linear-gradient(to bottom, ${C.cyan}, ${C.purple}, ${C.red})`,
        }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {roadmap.map((item, i) => (
            <div key={i} style={{
              display: 'flex', gap: '1rem', alignItems: 'flex-start',
              animation: `pres-slideLeft 0.5s ${0.2 + i * 0.1}s both`,
            }}>
              <div style={{
                width: '24px', height: '24px', borderRadius: '50%',
                background: `${item.color}20`, border: `2px solid ${item.color}`,
                position: 'absolute', left: '0',
                marginTop: '2px',
              }} />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.15rem' }}>
                  <span style={{ fontFamily: C.mono, color: item.color, fontSize: '0.8rem', fontWeight: 700 }}>{item.phase}</span>
                  <span style={{ color: C.text, fontWeight: 700, fontSize: '0.95rem' }}>{item.title}</span>
                </div>
                <div style={{ color: C.textSec, fontSize: '0.8rem' }}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom call to action */}
      <div style={{
        textAlign: 'center', padding: '1.5rem', borderRadius: '16px',
        background: `linear-gradient(135deg, ${C.cyan}08, ${C.green}08)`,
        border: `1px solid ${C.border}`,
        animation: 'pres-fadeUp 0.6s 0.8s both',
      }}>
        <div style={{
          fontSize: 'clamp(1.2rem, 2vw, 1.6rem)', fontWeight: 800, color: C.text, marginBottom: '0.5rem',
        }}>
          Securing India's {'\u20b9'}200 Lakh Crore Banking System
        </div>
        <div style={{ color: C.textSec, fontSize: '0.9rem' }}>
          One quantum-safe scan at a time.
        </div>
        <div style={{
          marginTop: '1rem', display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap',
        }}>
          <Badge color={C.cyan}>CryptoPulse</Badge>
          <Badge color={C.green}>Quantum-Ready</Badge>
          <Badge color={C.amber} bg={C.amberDim}>PNB Hackathon 2025-26</Badge>
        </div>
      </div>
    </div>
  );
}


/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════ */

const SLIDE_COMPONENTS = [
  { component: SlideTitle, label: 'Title' },
  { component: SlideProblem, label: 'Problem' },
  { component: SlideSolution, label: 'Solution' },
  { component: SlideInnovation, label: 'Innovation' },
  { component: SlideDemo, label: 'Live Demo' },
  { component: SlideArchitecture, label: 'Architecture' },
  { component: SlideRegulatory, label: 'Compliance' },
  { component: SlideResults, label: 'Results' },
  { component: SlideTeam, label: 'Vision' },
];

export default function Presentation() {
  const { scanId } = useParams();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [slideKey, setSlideKey] = useState(0); // for re-triggering animations
  const containerRef = useRef(null);

  useEffect(() => { injectStyles(); }, []);

  // Fullscreen API
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const goTo = useCallback((idx) => {
    const clamped = Math.max(0, Math.min(idx, SLIDE_COMPONENTS.length - 1));
    if (clamped !== currentSlide) {
      setCurrentSlide(clamped);
      setSlideKey(k => k + 1);
    }
  }, [currentSlide]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        goTo(currentSlide + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goTo(currentSlide - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goTo(SLIDE_COMPONENTS.length - 1);
      } else if (e.key === 'f' || e.key === 'F') {
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
          toggleFullscreen();
        }
      } else if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentSlide, goTo, toggleFullscreen]);

  const SlideComponent = SLIDE_COMPONENTS[currentSlide].component;
  const totalSlides = SLIDE_COMPONENTS.length;

  return (
    <div
      ref={containerRef}
      style={{
        background: C.bg,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: C.sans,
        color: C.text,
        position: 'relative',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      {/* Background grid */}
      <GridBg />

      {/* Top navigation bar */}
      <div style={{
        position: 'relative', zIndex: 10,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '0.75rem 1.5rem',
        borderBottom: `1px solid ${C.border}`,
        background: 'rgba(6, 10, 19, 0.8)',
        backdropFilter: 'blur(12px)',
      }}>
        {/* Left: branding */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{
            fontFamily: C.mono, fontWeight: 800, fontSize: '0.9rem',
            background: `linear-gradient(135deg, ${C.cyan}, ${C.green})`,
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}>CryptoPulse</span>
          <span style={{ color: C.textMuted, fontSize: '0.7rem' }}>|</span>
          <span style={{ color: C.textMuted, fontSize: '0.7rem' }}>PNB Hackathon 2025-26</span>
        </div>

        {/* Center: slide indicator */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          position: 'absolute', left: '50%', transform: 'translateX(-50%)',
        }}>
          <span style={{
            fontFamily: C.mono, fontSize: '0.75rem', color: C.cyan, fontWeight: 600,
          }}>
            {String(currentSlide + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
          </span>
          <span style={{ color: C.textMuted, fontSize: '0.7rem', marginLeft: '0.5rem' }}>
            {SLIDE_COMPONENTS[currentSlide].label}
          </span>
        </div>

        {/* Right: controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {!isFullscreen && scanId && (
            <Link to={`/results/${scanId}`} style={{
              color: C.textMuted, textDecoration: 'none', fontSize: '0.75rem',
              padding: '0.3rem 0.75rem', borderRadius: '6px',
              border: `1px solid ${C.border}`,
              transition: 'all 0.2s',
            }}>
              Back to Results
            </Link>
          )}
          <button
            onClick={toggleFullscreen}
            style={{
              padding: '0.35rem 0.85rem', borderRadius: '6px', cursor: 'pointer',
              background: C.cyanDim, border: `1px solid ${C.cyan}44`,
              color: C.cyan, fontSize: '0.75rem', fontWeight: 600,
              fontFamily: C.mono, transition: 'all 0.2s',
            }}
          >
            {isFullscreen ? 'ESC' : 'F Fullscreen'}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ position: 'relative', zIndex: 10, height: '2px', background: 'rgba(255,255,255,0.03)' }}>
        <div style={{
          height: '100%', background: `linear-gradient(90deg, ${C.cyan}, ${C.green})`,
          width: `${((currentSlide + 1) / totalSlides) * 100}%`,
          transition: 'width 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: `0 0 10px ${C.cyan}`,
        }} />
      </div>

      {/* Main slide area */}
      <div style={{
        flex: 1, position: 'relative', zIndex: 1,
        display: 'flex', alignItems: 'stretch',
        overflow: 'hidden',
      }}>
        {/* Left nav arrow (clickable region) */}
        <button
          onClick={() => goTo(currentSlide - 1)}
          disabled={currentSlide === 0}
          style={{
            position: 'absolute', left: 0, top: 0, bottom: 0, width: '60px',
            zIndex: 5, border: 'none', cursor: currentSlide === 0 ? 'default' : 'pointer',
            background: 'transparent', color: currentSlide === 0 ? 'transparent' : C.textMuted,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.5rem', opacity: 0.4, transition: 'opacity 0.2s',
          }}
          onMouseEnter={e => { if (currentSlide > 0) e.target.style.opacity = '1'; }}
          onMouseLeave={e => { e.target.style.opacity = '0.4'; }}
        >
          {'\u2039'}
        </button>

        {/* Slide content */}
        <div
          key={slideKey}
          className="pres-slide-enter"
          style={{
            flex: 1,
            padding: 'clamp(1.5rem, 3vw, 3rem) clamp(3rem, 6vw, 6rem)',
            display: 'flex', flexDirection: 'column',
            overflow: 'auto',
          }}
        >
          <SlideComponent />
        </div>

        {/* Right nav arrow */}
        <button
          onClick={() => goTo(currentSlide + 1)}
          disabled={currentSlide === totalSlides - 1}
          style={{
            position: 'absolute', right: 0, top: 0, bottom: 0, width: '60px',
            zIndex: 5, border: 'none',
            cursor: currentSlide === totalSlides - 1 ? 'default' : 'pointer',
            background: 'transparent',
            color: currentSlide === totalSlides - 1 ? 'transparent' : C.textMuted,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.5rem', opacity: 0.4, transition: 'opacity 0.2s',
          }}
          onMouseEnter={e => { if (currentSlide < totalSlides - 1) e.target.style.opacity = '1'; }}
          onMouseLeave={e => { e.target.style.opacity = '0.4'; }}
        >
          {'\u203a'}
        </button>
      </div>

      {/* Bottom navigation */}
      <div style={{
        position: 'relative', zIndex: 10,
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        padding: '0.75rem 1.5rem',
        borderTop: `1px solid ${C.border}`,
        background: 'rgba(6, 10, 19, 0.8)',
        backdropFilter: 'blur(12px)',
        gap: '0.5rem',
      }}>
        {SLIDE_COMPONENTS.map((s, i) => (
          <button
            key={i}
            className="pres-nav-dot"
            onClick={() => goTo(i)}
            title={s.label}
            style={{
              width: i === currentSlide ? '28px' : '10px',
              height: '10px',
              borderRadius: '5px',
              border: 'none',
              cursor: 'pointer',
              background: i === currentSlide
                ? `linear-gradient(90deg, ${C.cyan}, ${C.green})`
                : i < currentSlide ? C.textMuted : 'rgba(255,255,255,0.08)',
              transition: 'all 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
              boxShadow: i === currentSlide ? `0 0 8px ${C.cyan}` : 'none',
            }}
          />
        ))}

        {/* Keyboard hints */}
        <div style={{
          position: 'absolute', right: '1.5rem',
          display: 'flex', gap: '0.5rem', alignItems: 'center',
        }}>
          {[
            { key: '\u2190 \u2192', label: 'Navigate' },
            { key: 'F', label: 'Fullscreen' },
          ].map((hint, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span style={{
                padding: '1px 6px', borderRadius: '3px', fontSize: '0.6rem',
                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)',
                color: C.textMuted, fontFamily: C.mono,
              }}>{hint.key}</span>
              <span style={{ color: C.textMuted, fontSize: '0.6rem' }}>{hint.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
