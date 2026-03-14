import { Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import LanguageToggle from './LanguageToggle';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Settings, Users, Building2, LayoutDashboard, Shield } from 'lucide-react';

// Inject keyframe animations once
const styleId = 'cryptopulse-header-animations';
if (typeof document !== 'undefined' && !document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        @keyframes cpLogoGlow {
            0%, 100% { box-shadow: 0 0 8px rgba(0,180,255,0.4), 0 0 20px rgba(0,255,148,0.15); }
            50% { box-shadow: 0 0 16px rgba(0,180,255,0.7), 0 0 36px rgba(0,255,148,0.3); }
        }
        @keyframes cpLogoPulse {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.04); }
        }
        @keyframes liveDotPulse {
            0%, 100% { opacity: 1; box-shadow: 0 0 4px #00ff88; }
            50% { opacity: 0.5; box-shadow: 0 0 10px #00ff88, 0 0 20px rgba(0,255,136,0.3); }
        }
        @keyframes enterpriseBadgeGlow {
            0%, 100% { box-shadow: 0 0 6px rgba(0,180,255,0.3), inset 0 0 6px rgba(0,180,255,0.05); }
            50% { box-shadow: 0 0 14px rgba(0,180,255,0.55), inset 0 0 10px rgba(0,180,255,0.1); }
        }
        @keyframes gradientBorderShift {
            0% { background-position: 0% 50%; }
            100% { background-position: 100% 50%; }
        }
        .cp-nav-link { position: relative; }
        .cp-nav-link::after {
            content: '';
            position: absolute;
            bottom: -2px;
            left: 0;
            width: 0;
            height: 2px;
            background: linear-gradient(90deg, var(--accent-cyan), #00ff94);
            transition: width 0.3s ease;
        }
        .cp-nav-link:hover::after { width: 100%; }
        .cp-nav-link:hover { color: var(--text-primary) !important; }
    `;
    document.head.appendChild(style);
}

export default function Header() {
    const location = useLocation();
    const { user, signOut } = useAuth();
    const { t } = useLanguage();
    const [lastScanMinutes, setLastScanMinutes] = useState(2);

    // Simulate a ticking "last scan" counter
    useEffect(() => {
        const interval = setInterval(() => {
            setLastScanMinutes(prev => (prev >= 5 ? 1 : prev + 1));
        }, 60000);
        return () => clearInterval(interval);
    }, []);

    // Determine if we're in the enterprise/CISO section
    const isEnterprise = location.pathname.startsWith('/enterprise') ||
                         location.pathname.startsWith('/scan/') ||
                         location.pathname.startsWith('/results/') ||
                         location.pathname.startsWith('/ecosystem/') ||
                         location.pathname.startsWith('/reports/') ||
                         location.pathname.startsWith('/presentation/') ||
                         location.pathname.startsWith('/settings') ||
                         location.pathname.startsWith('/dashboard');

    const isActive = (path) => location.pathname === path;

    const navLinkStyle = (path) => ({
        color: isActive(path) ? 'var(--text-primary)' : 'var(--text-secondary)',
        textDecoration: 'none',
        fontSize: '0.9rem',
        fontWeight: isActive(path) ? 600 : 400,
        padding: '0.4rem 0',
        borderBottom: isActive(path) ? '2px solid var(--accent-cyan)' : '2px solid transparent',
        transition: 'all 0.25s ease',
        position: 'relative',
    });

    return (
        <header style={{
            padding: '0',
            background: 'rgba(5, 5, 5, 0.95)',
            backdropFilter: 'blur(16px)',
            position: 'sticky',
            top: 0,
            zIndex: 100,
            borderBottom: 'none',
        }}>
            {/* Main header row */}
            <div style={{ padding: '0.85rem 0' }}>
                <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', textDecoration: 'none', color: 'white' }}>
                            {/* Glowing CP Logo */}
                            <div style={{
                                width: '38px',
                                height: '38px',
                                background: 'linear-gradient(135deg, var(--accent-cyan), #00ff94)',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '1.15rem',
                                fontWeight: 800,
                                color: '#000',
                                animation: 'cpLogoGlow 3s ease-in-out infinite, cpLogoPulse 4s ease-in-out infinite',
                                letterSpacing: '-0.02em',
                            }}>
                                CP
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                                <span style={{
                                    fontSize: '1.3rem',
                                    fontWeight: 700,
                                    letterSpacing: '-0.02em',
                                    lineHeight: 1.1,
                                }}>
                                    CryptoPulse
                                </span>
                                <span style={{
                                    fontSize: '0.6rem',
                                    color: 'var(--text-muted)',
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
                            background: 'rgba(0, 255, 136, 0.08)',
                            border: '1px solid rgba(0, 255, 136, 0.2)',
                            borderRadius: '20px',
                            marginLeft: '0.25rem',
                        }}>
                            <div style={{
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                background: '#00ff88',
                                animation: 'liveDotPulse 2s ease-in-out infinite',
                            }} />
                            <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                color: '#00ff88',
                                letterSpacing: '0.1em',
                                fontFamily: 'var(--font-mono)',
                            }}>
                                LIVE
                            </span>
                        </div>

                        {/* Enterprise badge - enhanced */}
                        {isEnterprise && (
                            <span style={{
                                fontSize: '0.7rem',
                                fontFamily: 'var(--font-mono)',
                                color: 'var(--accent-cyan)',
                                background: 'rgba(0, 180, 255, 0.12)',
                                border: '1px solid rgba(0, 180, 255, 0.35)',
                                padding: '3px 12px',
                                borderRadius: '5px',
                                letterSpacing: '0.08em',
                                fontWeight: 700,
                                animation: 'enterpriseBadgeGlow 2.5s ease-in-out infinite',
                                textTransform: 'uppercase',
                            }}>
                                Enterprise
                            </span>
                        )}
                    </div>

                    {/* Citizen Navigation (Default) */}
                    {!isEnterprise && (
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
                                    background: 'linear-gradient(135deg, rgba(0,180,255,0.15), rgba(0,255,148,0.08))',
                                    border: '1px solid rgba(0, 180, 255, 0.35)',
                                    borderRadius: '8px',
                                    color: 'var(--accent-cyan)',
                                    textDecoration: 'none',
                                    fontSize: '0.9rem',
                                    fontWeight: 600,
                                    transition: 'all 0.3s ease',
                                    boxShadow: '0 0 12px rgba(0,180,255,0.1)',
                                }}
                            >
                                <Building2 size={15} /> Enterprise Scan
                            </Link>
                            <LanguageToggle />
                            {user ? (
                              <button onClick={() => signOut()} style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: 6, padding: '0.4rem 0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem', transition: 'all 0.2s ease' }}>
                                {t('nav.logout')}
                              </button>
                            ) : (
                              <Link to="/login" style={{ padding: '0.4rem 0.8rem', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 6, color: '#c4b5fd', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 500, transition: 'all 0.2s ease' }}>
                                {t('nav.login')}
                              </Link>
                            )}
                        </nav>
                    )}

                    {/* Enterprise/CISO Navigation */}
                    {isEnterprise && (
                        <nav style={{ display: 'flex', gap: '1.75rem', alignItems: 'center' }}>
                            <Link to="/enterprise" className="cp-nav-link" style={navLinkStyle('/enterprise')}>
                                New Scan
                            </Link>
                            {user && (
                                <Link to="/dashboard" className="cp-nav-link" style={{
                                    ...navLinkStyle('/dashboard'),
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem'
                                }}>
                                    <LayoutDashboard size={15} /> Dashboard
                                </Link>
                            )}
                            <Link to="/pricing" className="cp-nav-link" style={navLinkStyle('/pricing')}>
                                Pricing
                            </Link>
                            <Link to="/methodology" className="cp-nav-link" style={navLinkStyle('/methodology')}>
                                Methodology
                            </Link>
                            <Link to="/threat-intelligence" className="cp-nav-link" style={{
                                ...navLinkStyle('/threat-intelligence'),
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                            }}>
                                <Shield size={15} /> Threat Intel
                            </Link>
                            <Link to="/settings" className="cp-nav-link" style={{
                                ...navLinkStyle('/settings'),
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                            }}>
                                <Settings size={15} /> Settings
                            </Link>
                            <Link
                                to="/"
                                className="cp-nav-link"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    color: 'var(--text-muted)',
                                    textDecoration: 'none',
                                    fontSize: '0.85rem',
                                    opacity: 0.8,
                                    transition: 'opacity 0.2s ease',
                                }}
                            >
                                <Users size={14} /> Public Portal
                            </Link>
                            <LanguageToggle />
                            {user ? (
                              <button onClick={() => signOut()} style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: 6, padding: '0.4rem 0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem', transition: 'all 0.2s ease' }}>
                                {t('nav.logout')}
                              </button>
                            ) : (
                              <Link to="/login" style={{ padding: '0.4rem 0.8rem', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 6, color: '#c4b5fd', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 500, transition: 'all 0.2s ease' }}>
                                {t('nav.login')}
                              </Link>
                            )}
                        </nav>
                    )}
                </div>
            </div>

            {/* Mini status bar */}
            <div style={{
                borderTop: '1px solid rgba(255,255,255,0.04)',
                padding: '0.35rem 0',
                background: 'rgba(0,0,0,0.3)',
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
                        <span>Last Scan: <span style={{ color: '#00ff88' }}>{lastScanMinutes}m ago</span></span>
                        <span style={{ opacity: 0.3 }}>|</span>
                        <span>System: <span style={{ color: '#00ff88', fontWeight: 600 }}>OPERATIONAL</span></span>
                    </div>
                    {/* PNB Hackathon badge */}
                    <div style={{
                        fontSize: '0.6rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'rgba(255,255,255,0.3)',
                        letterSpacing: '0.05em',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                    }}>
                        <span style={{
                            display: 'inline-block',
                            width: '4px',
                            height: '4px',
                            background: '#c4b5fd',
                            borderRadius: '50%',
                            opacity: 0.6,
                        }} />
                        PNB Cybersecurity Hackathon 2025-26
                    </div>
                </div>
            </div>

            {/* Gradient bottom border */}
            <div style={{
                height: '2px',
                background: 'linear-gradient(90deg, transparent, var(--accent-cyan), #00ff94, var(--accent-cyan), transparent)',
                backgroundSize: '200% 100%',
                animation: 'gradientBorderShift 4s linear infinite',
                opacity: 0.6,
            }} />
        </header>
    );
}
