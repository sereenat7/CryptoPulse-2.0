import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../config';

const QUICK_TARGETS = ['pnb.bank.in', 'sbi.co.in', 'hdfc.com', 'icicibank.com', 'rbi.org.in'];

/* ── Animated counter hook ────────────────────────────────────── */
function useCounter(end, duration = 2000, startOnMount = true) {
    const [value, setValue] = useState(0);
    const ref = useRef(null);
    const started = useRef(false);

    useEffect(() => {
        if (!startOnMount) return;
        if (started.current) return;
        started.current = true;
        const startTime = performance.now();
        const tick = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // ease-out cubic
            const eased = 1 - Math.pow(1 - progress, 3);
            setValue(Math.round(eased * end));
            if (progress < 1) ref.current = requestAnimationFrame(tick);
        };
        ref.current = requestAnimationFrame(tick);
        return () => ref.current && cancelAnimationFrame(ref.current);
    }, [end, duration, startOnMount]);

    return value;
}

/* ── Quantum threat countdown ─────────────────────────────────── */
function daysUntilQuantumThreat() {
    // NIST estimates cryptographically-relevant quantum computers by ~2033
    const target = new Date('2033-01-01');
    const now = new Date();
    return Math.max(0, Math.ceil((target - now) / (1000 * 60 * 60 * 24)));
}

/* ── CSS keyframes injected once ──────────────────────────────── */
const styleId = 'landing-keyframes';
function injectKeyframes() {
    if (typeof document === 'undefined') return;
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        @keyframes lp-fadeUp {
            from { opacity: 0; transform: translateY(28px); }
            to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes lp-fadeIn {
            from { opacity: 0; }
            to   { opacity: 1; }
        }
        @keyframes lp-pulse {
            0%, 100% { opacity: 1; }
            50%      { opacity: 0.4; }
        }
        @keyframes lp-slideRight {
            from { width: 0; }
            to   { width: 100%; }
        }
        @keyframes lp-countGlow {
            0%, 100% { text-shadow: 0 0 8px rgba(220, 38, 38, 0.4); }
            50%      { text-shadow: 0 0 24px rgba(220, 38, 38, 0.8), 0 0 48px rgba(220, 38, 38, 0.3); }
        }
        @keyframes lp-scanLine {
            0%   { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
        }
        @keyframes lp-borderGlow {
            0%, 100% { border-color: rgba(8, 145, 178, 0.15); }
            50%      { border-color: rgba(8, 145, 178, 0.4); }
        }
        @keyframes lp-shimmer {
            0%   { background-position: -200% 0; }
            100% { background-position: 200% 0; }
        }
        @keyframes lp-float {
            0%, 100% { transform: translateY(0); }
            50%      { transform: translateY(-6px); }
        }
        @keyframes lp-typewriter {
            from { width: 0; }
            to   { width: 100%; }
        }
    `;
    document.head.appendChild(style);
}

/* ── Component ────────────────────────────────────────────────── */
export default function Landing() {
    const [domain, setDomain] = useState('');
    const navigate = useNavigate();
    const quantumDays = daysUntilQuantumThreat();

    const banksScanned = useCounter(20, 1800);
    const cipherSuites = useCounter(43, 2200);
    const qmsLayers = useCounter(6, 1200);
    const vulnFound = useCounter(147, 2600);

    useEffect(() => { injectKeyframes(); }, []);

    const [scanLoading, setScanLoading] = useState(false);
    const [scanError, setScanError] = useState('');

    const handleScan = async (e) => {
        e.preventDefault();
        const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        if (!cleanDomain) return;

        setScanLoading(true);
        setScanError('');

        try {
            const response = await fetch(`${API_BASE}/api/scan/start`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain: cleanDomain }),
            });

            if (response.ok) {
                const data = await response.json();
                navigate(`/scan/${data.scanId}?domain=${encodeURIComponent(cleanDomain)}`);
            } else if (response.status === 429) {
                setScanError('Rate limit exceeded. Please wait a few minutes (max 3 scans/hour).');
                setScanLoading(false);
            } else {
                const errorData = await response.json().catch(() => ({}));
                setScanError(errorData.detail || `Scan failed (status ${response.status}).`);
                setScanLoading(false);
            }
        } catch {
            setScanError('Could not connect to the scanning server. Please ensure it is running.');
            setScanLoading(false);
        }
    };

    const fadeUp = (delay = 0) => ({
        animation: `lp-fadeUp 0.7s ease-out ${delay}s both`,
    });

    const sectionStyle = {
        width: '100%',
        maxWidth: '960px',
        position: 'relative',
        zIndex: 5,
    };

    return (
        <div className="container cyber-grid" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            minHeight: 'calc(100vh - 80px)',
            padding: '2rem 24px 4rem',
        }}>
            <div className="scanline"></div>

            {/* ═══════════════════ THREAT BANNER ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '720px',
                marginBottom: '1rem',
                ...fadeUp(0.1),
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    padding: '10px 20px',
                    background: 'linear-gradient(90deg, rgba(220,38,38,0.08), rgba(220,38,38,0.15), rgba(220,38,38,0.08))',
                    border: '1px solid rgba(220, 38, 38, 0.25)',
                    borderRadius: '3px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.74rem',
                    letterSpacing: '0.1em',
                    color: '#f87171',
                    position: 'relative',
                    overflow: 'hidden',
                }}>
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0, height: '1px',
                        background: 'linear-gradient(90deg, transparent, rgba(220,38,38,0.6), transparent)',
                        animation: 'lp-scanLine 3s linear infinite',
                    }} />
                    <span style={{
                        width: 8, height: 8, borderRadius: '50%',
                        background: '#dc2626',
                        boxShadow: '0 0 8px #dc2626',
                        animation: 'lp-pulse 1.5s ease-in-out infinite',
                        flexShrink: 0,
                    }} />
                    <span>HARVEST NOW, DECRYPT LATER (HNDL) THREAT ACTIVE</span>
                    <span style={{ color: '#fca5a5', fontWeight: 600 }}>
                        — {quantumDays.toLocaleString()} DAYS REMAINING
                    </span>
                </div>
            </div>

            {/* ═══════════════════ HERO ═══════════════════ */}
            <div style={{
                textAlign: 'center',
                maxWidth: '860px',
                marginBottom: '3.5rem',
                zIndex: 5,
                position: 'relative',
            }}>
                {/* Status pill */}
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '1.5rem',
                    padding: '5px 14px',
                    background: 'rgba(0, 255, 148, 0.06)',
                    border: '1px solid rgba(0, 255, 148, 0.2)',
                    borderRadius: '2px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.7rem',
                    letterSpacing: '0.12em',
                    color: '#00ff94',
                    ...fadeUp(0.2),
                }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00ff94', boxShadow: '0 0 6px #00ff94', display: 'inline-block', animation: 'lp-pulse 2s ease-in-out infinite' }} />
                    PNB CYBERSECURITY HACKATHON 2025-26 — LIVE DEMO
                </div>

                <h1 style={{
                    fontSize: 'clamp(2rem, 5vw, 3.3rem)',
                    fontWeight: 700,
                    marginBottom: '1.25rem',
                    lineHeight: 1.12,
                    letterSpacing: '-0.03em',
                    ...fadeUp(0.3),
                }}>
                    No Indian bank is{' '}
                    <span style={{
                        background: 'linear-gradient(135deg, #dc2626, #f59e0b)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        backgroundClip: 'text',
                    }}>quantum-safe</span>{' '}
                    yet.
                    <br />
                    <span style={{
                        fontSize: 'clamp(1.1rem, 2.8vw, 1.8rem)',
                        fontWeight: 400,
                        color: 'var(--text-secondary)',
                        WebkitTextFillColor: 'var(--text-secondary)',
                        background: 'none',
                    }}>
                        CryptoPulse tells you exactly where the weakness lives.
                    </span>
                </h1>

                <p style={{
                    fontSize: '0.82rem',
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.06em',
                    marginBottom: '2.5rem',
                    ...fadeUp(0.4),
                }}>
                    NIST IR 8547 &middot; FIPS 203/204/205 &middot; CBOM CycloneDX 1.5 &middot; RBI Compliance Ready
                </p>

                {/* ── Terminal search ── */}
                <form onSubmit={handleScan} style={{ marginBottom: '1rem', ...fadeUp(0.5) }}>
                    <div style={{ display: 'flex', gap: '0', maxWidth: '680px', margin: '0 auto' }}>
                        <div className="terminal-input-wrap" style={{
                            flex: 1,
                            borderRight: 'none',
                            borderRadius: '4px 0 0 4px',
                            transition: 'all 0.3s ease',
                        }}>
                            <span className="terminal-prompt-symbol">root@cryptopulse:~#</span>
                            <input
                                type="text"
                                placeholder="./scan --host [bank-domain]"
                                value={domain}
                                onChange={(e) => setDomain(e.target.value)}
                                required
                                className="form-input"
                                style={{
                                    flex: 1,
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: '0.9rem',
                                    color: 'var(--text-primary)',
                                    fontFamily: 'var(--font-mono)',
                                    outline: 'none',
                                    letterSpacing: '0.02em',
                                }}
                                onFocus={e => {
                                    e.currentTarget.parentElement.style.background = 'rgba(10, 14, 22, 0.98)';
                                    e.currentTarget.parentElement.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2), inset 0 0 8px rgba(0, 180, 255, 0.05)';
                                }}
                                onBlur={e => {
                                    e.currentTarget.parentElement.style.background = '';
                                    e.currentTarget.parentElement.style.boxShadow = '';
                                }}
                            />
                            <span className="cursor-blink"></span>
                        </div>
                        <button type="submit" disabled={scanLoading} className="btn-execute cyber-btn" style={{
                            borderRadius: '0 4px 4px 0',
                            minWidth: '140px',
                            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                            opacity: scanLoading ? 0.7 : 1,
                        }}>
                            {scanLoading ? '[ INITIATING... ]' : '[ EXECUTE SCAN ]'}
                        </button>
                    </div>
                    {scanError && (
                        <div style={{
                            maxWidth: '680px',
                            margin: '0.5rem auto 0',
                            padding: '0.5rem 0.75rem',
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            borderRadius: '4px',
                            color: '#ef4444',
                            fontSize: '0.82rem',
                            fontFamily: 'var(--font-mono)',
                        }}>
                            {scanError}
                        </div>
                    )}
                </form>

                {/* ── Quick targets ── */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '1rem',
                    flexWrap: 'wrap',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.76rem',
                    ...fadeUp(0.6),
                }}>
                    <span style={{ color: 'var(--text-muted)' }}>Quick scan:</span>
                    {QUICK_TARGETS.map((t, i) => (
                        <button
                            key={t}
                            onClick={() => { setDomain(t); }}
                            style={{
                                background: i === 0
                                    ? 'linear-gradient(135deg, rgba(13,148,136,0.15), rgba(8,145,178,0.15))'
                                    : 'none',
                                border: i === 0 ? '1px solid rgba(13,148,136,0.4)' : 'none',
                                borderRadius: i === 0 ? '3px' : '0',
                                padding: i === 0 ? '2px 10px' : '0',
                                cursor: 'pointer',
                                color: i === 0 ? '#5eead4' : 'var(--text-secondary)',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.76rem',
                                fontWeight: i === 0 ? 600 : 400,
                                textShadow: i === 0 ? '0 0 8px rgba(94,234,212,0.3)' : 'none',
                            }}
                        >
                            {i === 0 ? `★ ${t}` : t}
                        </button>
                    ))}
                </div>
            </div>

            {/* ═══════════════════ STATS COUNTERS ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '0',
                marginBottom: '3.5rem',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                background: 'var(--bg-surface)',
                ...fadeUp(0.7),
            }}>
                {[
                    { value: banksScanned, suffix: '+', label: 'Indian Banks Scanned', color: 'var(--accent-cyan)' },
                    { value: cipherSuites, suffix: '+', label: 'Cipher Suites Analyzed', color: 'var(--accent-primary)' },
                    { value: qmsLayers, suffix: '-Layer', label: 'QMS Scoring Engine', color: 'var(--status-warning)' },
                    { value: vulnFound, suffix: '+', label: 'Vulnerabilities Found', color: 'var(--status-critical)' },
                ].map(({ value, suffix, label, color }, i) => (
                    <div key={label} style={{
                        padding: '1.75rem 1.25rem',
                        textAlign: 'center',
                        borderRight: i < 3 ? '1px solid var(--border-color)' : 'none',
                    }}>
                        <div style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 'clamp(1.6rem, 3vw, 2.2rem)',
                            fontWeight: 700,
                            color,
                            marginBottom: '0.4rem',
                            textShadow: `0 0 20px ${color}44`,
                        }}>
                            {value}{suffix}
                        </div>
                        <div style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.68rem',
                            color: 'var(--text-muted)',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                        }}>
                            {label}
                        </div>
                    </div>
                ))}
            </div>

            {/* ═══════════════════ QUANTUM THREAT GAUGE ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                marginBottom: '3.5rem',
                padding: '2rem',
                border: '1px solid rgba(220, 38, 38, 0.2)',
                borderRadius: '4px',
                background: 'linear-gradient(180deg, rgba(220,38,38,0.04), rgba(10,10,10,0.95))',
                textAlign: 'center',
                ...fadeUp(0.8),
            }}>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.7rem',
                    letterSpacing: '0.15em',
                    color: 'var(--text-muted)',
                    marginBottom: '0.75rem',
                    textTransform: 'uppercase',
                }}>
                    Estimated Days Until Cryptographically Relevant Quantum Computer
                </div>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'clamp(2.5rem, 6vw, 4rem)',
                    fontWeight: 700,
                    color: '#dc2626',
                    animation: 'lp-countGlow 3s ease-in-out infinite',
                    marginBottom: '0.5rem',
                    lineHeight: 1,
                }}>
                    ~{quantumDays.toLocaleString()}
                </div>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    color: 'var(--text-secondary)',
                    letterSpacing: '0.04em',
                }}>
                    Every day of inaction = more encrypted data harvestable for future decryption
                </div>

                {/* Threat progress bar */}
                <div style={{
                    marginTop: '1.25rem',
                    height: '4px',
                    background: 'rgba(255,255,255,0.05)',
                    borderRadius: '2px',
                    overflow: 'hidden',
                    maxWidth: '500px',
                    margin: '1.25rem auto 0',
                }}>
                    <div style={{
                        height: '100%',
                        width: `${Math.max(5, 100 - (quantumDays / 3650) * 100)}%`,
                        background: 'linear-gradient(90deg, #22c55e, #f59e0b, #dc2626)',
                        borderRadius: '2px',
                        transition: 'width 2s ease-out',
                    }} />
                </div>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    maxWidth: '500px',
                    margin: '0.4rem auto 0',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.6rem',
                    color: 'var(--text-muted)',
                }}>
                    <span>TODAY — data being harvested</span>
                    <span>Q-DAY — all RSA/ECC broken</span>
                </div>
            </div>

            {/* ═══════════════════ NO BANK IS SAFE ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                marginBottom: '3.5rem',
                padding: '1.5rem 2rem',
                border: '1px solid rgba(245, 158, 11, 0.2)',
                borderRadius: '4px',
                background: 'rgba(245, 158, 11, 0.03)',
                display: 'flex',
                alignItems: 'center',
                gap: '1.25rem',
                ...fadeUp(0.9),
            }}>
                <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    border: '2px solid rgba(245, 158, 11, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.4rem',
                    flexShrink: 0,
                    animation: 'lp-pulse 2s ease-in-out infinite',
                }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                </div>
                <div>
                    <div style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: '#fbbf24',
                        marginBottom: '0.3rem',
                        letterSpacing: '0.04em',
                    }}>
                        FINDING: 0 out of 20 Indian banks have post-quantum readiness
                    </div>
                    <div style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                        lineHeight: 1.6,
                    }}>
                        Our scans reveal that all major Indian banks — including PNB, SBI, HDFC, ICICI, and others — still rely on
                        RSA-2048 and ECDHE key exchanges vulnerable to Shor's algorithm. Migration must begin now.
                    </div>
                </div>
            </div>

            {/* ═══════════════════ HOW IT WORKS ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                marginBottom: '3.5rem',
                ...fadeUp(1.0),
            }}>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.7rem',
                    letterSpacing: '0.2em',
                    color: 'var(--accent-cyan)',
                    marginBottom: '0.5rem',
                    textTransform: 'uppercase',
                }}>
                    [ How CryptoPulse Works ]
                </div>
                <h2 style={{
                    fontSize: '1.5rem',
                    fontWeight: 600,
                    marginBottom: '2rem',
                    color: 'var(--text-primary)',
                }}>
                    4-Stage Quantum Vulnerability Pipeline
                </h2>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '0',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    background: 'var(--bg-surface)',
                    overflow: 'hidden',
                }}>
                    {[
                        {
                            step: '01',
                            icon: (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent-cyan)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="12" cy="12" r="10" />
                                    <line x1="12" y1="8" x2="12" y2="16" />
                                    <line x1="8" y1="12" x2="16" y2="12" />
                                </svg>
                            ),
                            title: 'TLS Handshake Capture',
                            desc: 'Intercept and analyze the full TLS 1.2/1.3 handshake, extracting cipher suites, certificates, and key exchange parameters.',
                            color: 'var(--accent-cyan)',
                        },
                        {
                            step: '02',
                            icon: (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                                </svg>
                            ),
                            title: 'Crypto Inventory (CBOM)',
                            desc: 'Generate a CycloneDX 1.5 Cryptographic Bill of Materials mapping every algorithm in the stack.',
                            color: 'var(--accent-primary)',
                        },
                        {
                            step: '03',
                            icon: (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--status-warning)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                                </svg>
                            ),
                            title: 'Quantum Risk Scoring',
                            desc: '6-layer QMS engine evaluates migration difficulty, HNDL exposure, and ecosystem dependency risk.',
                            color: 'var(--status-warning)',
                        },
                        {
                            step: '04',
                            icon: (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--status-ready)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                    <line x1="16" y1="13" x2="8" y2="13" />
                                    <line x1="16" y1="17" x2="8" y2="17" />
                                </svg>
                            ),
                            title: 'RBI-Ready Report',
                            desc: 'Actionable migration roadmap with prioritized remediation steps, vendor analysis, and compliance mapping.',
                            color: 'var(--status-ready)',
                        },
                    ].map(({ step, icon, title, desc, color }, i) => (
                        <div key={step} style={{
                            padding: '1.75rem 1.25rem',
                            borderRight: i < 3 ? '1px solid var(--border-color)' : 'none',
                            position: 'relative',
                            animation: `lp-fadeUp 0.6s ease-out ${1.0 + i * 0.15}s both`,
                        }}>
                            {/* Step connector arrow */}
                            {i < 3 && (
                                <div style={{
                                    position: 'absolute',
                                    right: '-8px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    zIndex: 2,
                                    color: 'var(--text-muted)',
                                    fontSize: '0.9rem',
                                    fontFamily: 'var(--font-mono)',
                                }}>
                                    {'>'}
                                </div>
                            )}
                            <div style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.65rem',
                                color,
                                letterSpacing: '0.15em',
                                marginBottom: '1rem',
                            }}>
                                STEP {step}
                            </div>
                            <div style={{ marginBottom: '0.75rem', opacity: 0.85 }}>{icon}</div>
                            <div style={{
                                fontWeight: 600,
                                fontSize: '0.88rem',
                                color: 'var(--text-primary)',
                                marginBottom: '0.5rem',
                            }}>
                                {title}
                            </div>
                            <div style={{
                                fontSize: '0.72rem',
                                color: 'var(--text-muted)',
                                lineHeight: 1.65,
                            }}>
                                {desc}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ═══════════════════ CAPABILITY COLUMNS ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '0',
                marginBottom: '3.5rem',
                fontFamily: 'var(--font-mono)',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                background: 'var(--bg-surface)',
                overflow: 'hidden',
                ...fadeUp(1.2),
            }}>
                {[
                    {
                        tag: '[QMS Score]',
                        tagColor: 'var(--accent-cyan)',
                        title: 'Migration',
                        sub: 'difficulty score',
                        desc: 'Per-algorithm readiness weighted against NIST PQC timelines and bank-specific infrastructure.',
                    },
                    {
                        tag: '[Ecosystem Risk]',
                        tagColor: 'var(--status-warning)',
                        title: 'Third-party',
                        sub: 'weak links',
                        desc: 'Cross-institutional attack surface: NPCI, UPI rails, KYC gateways, and payment processors.',
                    },
                    {
                        tag: '[CBOM Output]',
                        tagColor: 'var(--status-ready)',
                        title: 'Regulatory',
                        sub: 'ready report',
                        desc: 'CycloneDX 1.5 bill-of-materials formatted for RBI audit submission and compliance review.',
                    },
                ].map(({ tag, tagColor, title, sub, desc }, i) => (
                    <div key={tag} style={{
                        padding: '1.75rem 1.5rem',
                        borderRight: i < 2 ? '1px solid var(--border-color)' : 'none',
                    }}>
                        <div style={{ color: tagColor, marginBottom: '0.6rem', fontSize: '0.78rem', letterSpacing: '0.06em' }}>{tag}</div>
                        <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '0.15rem', fontSize: '0.92rem' }}>{title}</div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: '0.75rem' }}>{sub}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', lineHeight: 1.65 }}>{desc}</div>
                    </div>
                ))}
            </div>

            {/* ═══════════════════ POWERED BY / STANDARDS ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '860px',
                marginBottom: '3.5rem',
                ...fadeUp(1.3),
            }}>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.65rem',
                    letterSpacing: '0.2em',
                    color: 'var(--text-muted)',
                    textAlign: 'center',
                    marginBottom: '1.25rem',
                    textTransform: 'uppercase',
                }}>
                    Built on Global Cryptographic Standards
                </div>
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gap: '0',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    background: 'var(--bg-surface)',
                    overflow: 'hidden',
                }}>
                    {[
                        { code: 'FIPS 203', name: 'ML-KEM', note: 'Key Encapsulation' },
                        { code: 'FIPS 204', name: 'ML-DSA', note: 'Digital Signatures' },
                        { code: 'FIPS 205', name: 'SLH-DSA', note: 'Hash Signatures' },
                        { code: 'CDX 1.5', name: 'CycloneDX', note: 'Crypto BOM' },
                        { code: 'IR 8547', name: 'NIST PQC', note: 'Transition Guide' },
                    ].map(({ code, name, note }, i) => (
                        <div key={code} style={{
                            padding: '1.25rem 0.75rem',
                            textAlign: 'center',
                            borderRight: i < 4 ? '1px solid var(--border-color)' : 'none',
                            animation: `lp-fadeIn 0.5s ease-out ${1.3 + i * 0.1}s both`,
                        }}>
                            <div style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.85rem',
                                fontWeight: 600,
                                color: 'var(--accent-cyan)',
                                marginBottom: '0.25rem',
                                letterSpacing: '0.04em',
                            }}>
                                {code}
                            </div>
                            <div style={{
                                fontSize: '0.76rem',
                                color: 'var(--text-primary)',
                                fontWeight: 500,
                                marginBottom: '0.15rem',
                            }}>
                                {name}
                            </div>
                            <div style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.6rem',
                                color: 'var(--text-muted)',
                                letterSpacing: '0.06em',
                            }}>
                                {note}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ═══════════════════ CTA FOOTER ═══════════════════ */}
            <div style={{
                ...sectionStyle,
                maxWidth: '680px',
                textAlign: 'center',
                padding: '2rem',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                background: 'linear-gradient(180deg, rgba(8,145,178,0.04), rgba(10,10,10,0.95))',
                animation: 'lp-borderGlow 4s ease-in-out infinite',
                marginBottom: '2rem',
                ...fadeUp(1.5),
            }}>
                <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    letterSpacing: '0.15em',
                    color: 'var(--accent-cyan)',
                    marginBottom: '0.75rem',
                    textTransform: 'uppercase',
                }}>
                    Ready to assess your quantum risk?
                </div>
                <div style={{
                    fontSize: '1.1rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    marginBottom: '1.25rem',
                }}>
                    Start with PNB — scan <span style={{ color: 'var(--accent-primary)' }}>pnb.bank.in</span> now
                </div>
                <button
                    onClick={() => navigate('/scan/pnb.bank.in')}
                    className="btn-execute cyber-btn"
                    style={{
                        padding: '0.75rem 2.5rem',
                        fontSize: '0.85rem',
                        borderRadius: '4px',
                        transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                        background: 'linear-gradient(135deg, rgba(13,148,136,0.2), rgba(8,145,178,0.2))',
                        border: '1px solid rgba(13,148,136,0.4)',
                    }}
                >
                    [ SCAN PNB NOW ]
                </button>
            </div>

            {/* ── Bottom attribution ── */}
            <div style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.6rem',
                color: 'var(--text-muted)',
                letterSpacing: '0.1em',
                textAlign: 'center',
                marginTop: '0.5rem',
                ...fadeUp(1.6),
            }}>
                CryptoPulse v2.0 — Quantum-Safe Cryptographic Scanner for Indian Banking
            </div>
        </div>
    );
}
