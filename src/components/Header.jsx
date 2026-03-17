import { Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import LanguageToggle from './LanguageToggle';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Building2, Shield } from 'lucide-react';

// Inject keyframe animations once
const styleId = 'cryptopulse-header-animations';
if (typeof document !== 'undefined' && !document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        @keyframes liveDotPulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.3; }
        }
        .cp-nav-link { position: relative; }
        .cp-nav-link::after {
            content: '';
            position: absolute;
            bottom: -2px;
            left: 0;
            width: 0;
            height: 3px;
            background: #000000;
            transition: width 0.3s ease;
        }
        .cp-nav-link:hover::after { width: 100%; }
        .cp-nav-link:hover { color: #111111 !important; }
    `;
    document.head.appendChild(style);
}

export default function Header() {
    const location = useLocation();
    const { user, signOut } = useAuth();
    const { t } = useLanguage();
    const [lastScanMinutes, setLastScanMinutes] = useState(2);

    useEffect(() => {
        const interval = setInterval(() => {
            setLastScanMinutes(prev => (prev >= 5 ? 1 : prev + 1));
        }, 60000);
        return () => clearInterval(interval);
    }, []);

    const isActive = (path) => location.pathname === path;

    const navLinkStyle = (path) => ({
        color: isActive(path) ? '#111111' : '#555555',
        textDecoration: 'none',
        fontSize: '0.85rem',
        fontWeight: isActive(path) ? 800 : 600,
        padding: '0.4rem 0',
        borderBottom: isActive(path) ? '3px solid #000000' : '3px solid transparent',
        textTransform: 'uppercase',
        letterSpacing: '0.02em',
        transition: 'all 0.25s ease',
        position: 'relative',
    });

    return (
        <header style={{
            padding: '0',
            background: '#F5F1E8',
            position: 'sticky',
            top: 0,
            zIndex: 100,
            borderBottom: '4px solid #000000',
            boxShadow: '0 4px 0px #000000',
        }}>
            {/* Main header row */}
            <div style={{ padding: '0.85rem 0' }}>
                <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', textDecoration: 'none', color: '#111111' }}>
                            <div style={{
                                width: '38px',
                                height: '38px',
                                background: '#FFD400',
                                border: '3px solid #000000',
                                boxShadow: '3px 3px 0px #000000',
                                borderRadius: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '1.15rem',
                                fontWeight: 800,
                                color: '#111111',
                                letterSpacing: '-0.02em',
                            }}>
                                CP
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                                <span style={{
                                    fontSize: '1.3rem',
                                    fontWeight: 900,
                                    letterSpacing: '-0.02em',
                                    lineHeight: 1.1,
                                    color: '#111111',
                                    fontFamily: "'Anton', 'Bebas Neue', sans-serif",
                                }}>
                                    CryptoPulse
                                </span>
                                <span style={{
                                    fontSize: '0.6rem',
                                    color: '#666666',
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    fontFamily: 'var(--font-mono)',
                                }}>
                                    Quantum-Safe Scanner
                                </span>
                            </div>
                        </Link>

                        {/* LIVE indicator */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '3px 10px',
                            background: '#00FF85',
                            border: '3px solid #000000',
                            borderRadius: '999px',
                            marginLeft: '0.25rem',
                        }}>
                            <div style={{
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                background: '#111111',
                                animation: 'liveDotPulse 2s ease-in-out infinite',
                            }} />
                            <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                color: '#111111',
                                letterSpacing: '0.1em',
                                fontFamily: 'var(--font-mono)',
                            }}>
                                LIVE
                            </span>
                        </div>
                    </div>

                    {/* Citizen Navigation */}
                    <nav style={{ display: 'flex', gap: '1.75rem', alignItems: 'center' }}>
                        <Link to="/leaderboard" className="cp-nav-link" style={navLinkStyle('/leaderboard')}>
                            Leaderboard
                        </Link>
                        <Link to="/methodology" className="cp-nav-link" style={navLinkStyle('/methodology')}>
                            How It Works
                        </Link>
                        <Link to="/threat-intelligence" className="cp-nav-link" style={{
                            ...navLinkStyle('/threat-intelligence'),
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                        }}>
                            <Shield size={15} /> Threat Intel
                        </Link>
                        <Link
                            to="/enterprise"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                                padding: '0.5rem 1rem',
                                background: '#FFD400',
                                border: '3px solid #000000',
                                borderRadius: '8px',
                                color: '#111111',
                                textDecoration: 'none',
                                fontSize: '0.85rem',
                                fontWeight: 800,
                                textTransform: 'uppercase',
                                transition: 'all 0.3s ease',
                                boxShadow: '3px 3px 0px #000000',
                            }}
                        >
                            <Building2 size={15} /> Enterprise Scan
                        </Link>
                        <LanguageToggle />
                        {user ? (
                          <button onClick={() => signOut()} style={{ background: '#FFFFFF', border: '3px solid #000000', boxShadow: '3px 3px 0px #000000', borderRadius: 8, padding: '0.4rem 0.8rem', color: '#111111', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, transition: 'all 0.2s ease' }}>
                            {t('nav.logout')}
                          </button>
                        ) : (
                          <Link to="/login" style={{ padding: '0.4rem 0.8rem', background: '#8B5CF6', border: '3px solid #000000', boxShadow: '3px 3px 0px #000000', borderRadius: 8, color: '#FFFFFF', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 700, transition: 'all 0.2s ease' }}>
                            {t('nav.login')}
                          </Link>
                        )}
                    </nav>
                </div>
            </div>

            {/* Mini status bar */}
            <div style={{
                borderTop: '3px solid #000000',
                padding: '0.4rem 0',
                background: '#111111',
            }}>
                <div className="container" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                }}>
                    <div style={{
                        display: 'flex',
                        gap: '1.5rem',
                        alignItems: 'center',
                        fontSize: '0.68rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--text-muted)',
                        letterSpacing: '0.02em',
                    }}>
                        <span>20 Banks Tracked</span>
                        <span style={{ opacity: 0.3 }}>|</span>
                        <span>Last Scan: <span style={{ color: '#00FF85' }}>{lastScanMinutes}m ago</span></span>
                        <span style={{ opacity: 0.3 }}>|</span>
                        <span>System: <span style={{ color: '#00FF85', fontWeight: 600 }}>OPERATIONAL</span></span>
                    </div>
                    <div style={{
                        fontSize: '0.6rem',
                        fontFamily: 'var(--font-mono)',
                        color: '#888888',
                        letterSpacing: '0.05em',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                    }}>
                        <span style={{
                            display: 'inline-block',
                            width: '4px',
                            height: '4px',
                            background: '#8B5CF6',
                            borderRadius: '50%',
                        }} />
                        PNB Cybersecurity Hackathon 2025-26
                    </div>
                </div>
            </div>

            {/* Bottom accent stripe */}
            <div style={{
                height: '4px',
                background: '#FFD400',
            }} />
        </header>
    );
}
