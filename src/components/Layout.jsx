import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';

// Inject scroll-to-top button animation
const layoutStyleId = 'cryptopulse-layout-animations';
if (typeof document !== 'undefined' && !document.getElementById(layoutStyleId)) {
    const style = document.createElement('style');
    style.id = layoutStyleId;
    style.textContent = `
        .cp-scroll-top {
            position: fixed;
            bottom: 2rem;
            right: 2rem;
            width: 42px;
            height: 42px;
            border-radius: 10px;
            background: rgba(0, 180, 255, 0.15);
            border: 1px solid rgba(0, 180, 255, 0.3);
            color: var(--accent-cyan);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.1rem;
            z-index: 90;
            backdrop-filter: blur(12px);
            transition: all 0.3s ease;
            box-shadow: 0 4px 20px rgba(0,0,0,0.3);
        }
        .cp-scroll-top:hover {
            background: rgba(0, 180, 255, 0.25);
            box-shadow: 0 0 20px rgba(0,180,255,0.2);
            transform: translateY(-2px);
        }
    `;
    document.head.appendChild(style);
}

export default function Layout() {
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 300);
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <>
            <Header />

            {/* Gradient separator: header -> main */}
            <div style={{
                height: '1px',
                background: 'linear-gradient(90deg, transparent, rgba(0,180,255,0.15), rgba(0,255,148,0.1), rgba(0,180,255,0.15), transparent)',
            }} />

            <main style={{ flex: 1, padding: '2rem 0', minHeight: 'calc(100vh - 200px)' }}>
                <Outlet />
            </main>

            {/* Gradient separator: main -> footer */}
            <div style={{
                height: '1px',
                background: 'linear-gradient(90deg, transparent, rgba(0,180,255,0.12), rgba(0,255,148,0.08), rgba(0,180,255,0.12), transparent)',
            }} />

            {/* Professional Footer */}
            <footer style={{
                padding: '1.25rem 0',
                background: 'rgba(2, 2, 2, 0.95)',
                borderTop: '1px solid rgba(255,255,255,0.04)',
            }}>
                <div className="container" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                }}>
                    {/* Left */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.75rem',
                        color: 'var(--text-muted)',
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.01em',
                    }}>
                        <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '20px',
                            height: '20px',
                            background: 'linear-gradient(135deg, var(--accent-cyan), #00ff94)',
                            borderRadius: '4px',
                            fontSize: '0.55rem',
                            fontWeight: 800,
                            color: '#000',
                        }}>CP</span>
                        <span>CryptoPulse v2.0</span>
                        <span style={{ opacity: 0.3 }}>&mdash;</span>
                        <span style={{ color: 'rgba(255,255,255,0.35)' }}>Quantum Migration Intelligence</span>
                    </div>

                    {/* Center */}
                    <div style={{
                        fontSize: '0.65rem',
                        color: 'rgba(255,255,255,0.25)',
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.02em',
                        textAlign: 'center',
                    }}>
                        Powered by NIST FIPS 203/204/205 &middot; CycloneDX 1.6 &middot; India NQM 2026
                    </div>

                    {/* Right */}
                    <div style={{
                        fontSize: '0.68rem',
                        color: 'rgba(255,255,255,0.3)',
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.03em',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                    }}>
                        <span style={{
                            display: 'inline-block',
                            width: '5px',
                            height: '5px',
                            background: '#c4b5fd',
                            borderRadius: '50%',
                            opacity: 0.5,
                        }} />
                        PNB Cybersecurity Hackathon 2025-26
                    </div>
                </div>
            </footer>

            {/* Scroll-to-top button */}
            {showScrollTop && (
                <button
                    className="cp-scroll-top"
                    onClick={scrollToTop}
                    aria-label="Scroll to top"
                >
                    &#8593;
                </button>
            )}
        </>
    );
}
