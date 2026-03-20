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
            right: 110px;
            width: 48px;
            height: 48px;
            border-radius: 8px;
            background: #FFD400;
            border: 3px solid #000000;
            color: #111111;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.2rem;
            font-weight: 900;
            z-index: 90;
            box-shadow: 4px 4px 0px #000000;
            transition: all 0.12s ease-out;
        }
        .cp-scroll-top:hover {
            transform: translate(2px, 2px);
            box-shadow: 2px 2px 0px #000000;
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
                height: '3px',
                background: '#000000',
            }} />

            <main style={{ flex: 1, padding: '2rem 0', minHeight: 'calc(100vh - 200px)' }}>
                <Outlet />
            </main>

            {/* Gradient separator: main -> footer */}
            <div style={{
                height: '3px',
                background: '#000000',
            }} />

            {/* Professional Footer */}
            <footer style={{
                padding: '1.25rem 0',
                background: '#fceecc',
                borderTop: '4px solid #000000',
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
                        color: '#555555',
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.01em',
                    }}>
                        <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '20px',
                            height: '20px',
                            background: '#FFD400',
                            border: '2px solid #000000',
                            borderRadius: '4px',
                            fontSize: '0.55rem',
                            fontWeight: 800,
                            color: '#111111',
                        }}>CP</span>
                        <span>CryptoPulse v2.0</span>
                        <span style={{ opacity: 0.3 }}>&mdash;</span>
                        <span style={{ color: '#888888' }}>Quantum Migration Intelligence</span>
                    </div>

                    {/* Center */}
                    <div style={{
                        fontSize: '0.65rem',
                        color: '#888888',
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.02em',
                        textAlign: 'center',
                    }}>
                        Powered by NIST FIPS 203/204/205 &middot; CycloneDX 1.6 &middot; India NQM 2026
                    </div>

                    {/* Right */}
                    <div style={{
                        fontSize: '0.68rem',
                        color: '#888888',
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
                            background: '#8B5CF6',
                            borderRadius: '50%',
                            opacity: 1,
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
