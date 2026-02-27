import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const QUICK_TARGETS = ['hdfc.com', 'sbi.co.in', 'icicibank.com'];

export default function Landing() {
    const [domain, setDomain] = useState('');
    const navigate = useNavigate();

    const handleScan = (e) => {
        e.preventDefault();
        if (domain.trim()) {
            navigate(`/scan/${encodeURIComponent(domain.trim())}`);
        }
    };

    return (
        <div className="container cyber-grid" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 'calc(100vh - 160px)',
            padding: '3rem 24px',
        }}>
            <div className="scanline"></div>

            {/* Hero Section */}
            <div style={{ textAlign: 'center', maxWidth: '820px', marginBottom: '4.5rem', zIndex: 5, position: 'relative' }}>

                {/* Status pill */}
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '2rem',
                    padding: '5px 14px',
                    background: 'rgba(0, 255, 148, 0.06)',
                    border: '1px solid rgba(0, 255, 148, 0.2)',
                    borderRadius: '2px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    letterSpacing: '0.12em',
                    color: '#00ff94',
                }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00ff94', boxShadow: '0 0 6px #00ff94', display: 'inline-block' }}></span>
                    LIVE THREAT INTELLIGENCE ACTIVE — RBI Q2 2025
                </div>

                <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.5rem)', fontWeight: 700, marginBottom: '1.5rem', lineHeight: 1.15, letterSpacing: '-0.03em' }}>
                    India's banks are{` `}
                    <span className="cyberpunk-glitch">quantum-vulnerable.</span>
                </h1>

                <p style={{ fontSize: '1.15rem', color: 'var(--text-secondary)', maxWidth: '560px', margin: '0 auto 0.75rem', lineHeight: 1.7 }}>
                    We tell you exactly how bad — and where the real weakness actually lives.
                </p>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', letterSpacing: '0.06em', marginBottom: '2.5rem' }}>
                    NIST IR 8547 · CBOM CycloneDX 1.5 · HNDL Risk Modeling
                </p>

                {/* Terminal search */}
                <form onSubmit={handleScan} style={{ marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', gap: '0', maxWidth: '660px', margin: '0 auto' }}>
                        <div className="terminal-input-wrap" style={{ flex: 1, borderRight: 'none', borderRadius: '4px 0 0 4px' }}>
                            <span className="terminal-prompt-symbol">root@cryptopulse:~#</span>
                            <input
                                type="text"
                                placeholder="./scan --host [bank-domain]"
                                value={domain}
                                onChange={(e) => setDomain(e.target.value)}
                                required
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
                            />
                            <span className="cursor-blink"></span>
                        </div>
                        <button type="submit" className="btn-execute" style={{ borderRadius: '0 4px 4px 0', minWidth: '130px' }}>
                            [ EXECUTE ]
                        </button>
                    </div>
                </form>

                {/* Quick targets */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: '1.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Targets:</span>
                    {QUICK_TARGETS.map(t => (
                        <button
                            key={t}
                            onClick={() => setDomain(t)}
                            style={{
                                background: 'none', border: 'none', cursor: 'pointer',
                                color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)',
                                fontSize: '0.78rem', transition: 'color 0.15s',
                                padding: 0,
                            }}
                            onMouseEnter={e => e.target.style.color = 'var(--accent-cyan)'}
                            onMouseLeave={e => e.target.style.color = 'var(--text-secondary)'}
                        >
                            {t}
                        </button>
                    ))}
                </div>
            </div>

            {/* Divider */}
            <div style={{ width: '100%', maxWidth: '820px', borderBottom: '1px solid var(--border-color)', marginBottom: '3rem', position: 'relative', zIndex: 5 }}>
                <div style={{
                    position: 'absolute', top: '-1px', left: 0,
                    width: '80px', height: '1px', background: 'linear-gradient(90deg, var(--accent-cyan), transparent)'
                }}></div>
            </div>

            {/* Capability columns */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '0',
                width: '100%',
                maxWidth: '820px',
                fontFamily: 'var(--font-mono)',
                position: 'relative',
                zIndex: 5,
            }}>
                {[
                    {
                        tag: '[QMS Score]',
                        tagColor: 'var(--accent-cyan)',
                        title: 'Migration',
                        sub: 'difficulty score',
                        desc: 'Per-algorithm readiness weighted against NIST PQC timelines.',
                        align: 'flex-start',
                    },
                    {
                        tag: '[Ecosystem Risk]',
                        tagColor: 'var(--status-warning)',
                        title: 'Third-party',
                        sub: 'weak links',
                        desc: 'Cross-institutional attack surface: NPCI, KYC, payment rails.',
                        align: 'center',
                    },
                    {
                        tag: '[CBOM Output]',
                        tagColor: 'var(--status-ready)',
                        title: 'Regulatory',
                        sub: 'ready report',
                        desc: 'CycloneDX 1.5 bill-of-materials for RBI audit submission.',
                        align: 'flex-end',
                    },
                ].map(({ tag, tagColor, title, sub, desc, align }) => (
                    <div key={tag} style={{ display: 'flex', flexDirection: 'column', alignItems: align, padding: '0 1rem' }}>
                        <div style={{ color: tagColor, marginBottom: '0.6rem', fontSize: '0.82rem', letterSpacing: '0.04em' }}>{tag}</div>
                        <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '0.15rem', fontSize: '0.95rem' }}>{title}</div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{sub}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', lineHeight: 1.6, maxWidth: '200px', textAlign: align === 'center' ? 'center' : align === 'flex-end' ? 'right' : 'left' }}>{desc}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}
