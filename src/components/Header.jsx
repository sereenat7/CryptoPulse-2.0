import { Link, useLocation } from 'react-router-dom';
import LanguageToggle from './LanguageToggle';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Settings, Users, Building2, LayoutDashboard, Shield } from 'lucide-react';

export default function Header() {
    const location = useLocation();
    const { user, signOut } = useAuth();
    const { t } = useLanguage();
    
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
        transition: 'all 0.15s',
    });

    return (
        <header style={{
            padding: '1rem 0',
            borderBottom: '1px solid var(--border-color)',
            background: 'rgba(5, 5, 5, 0.9)',
            backdropFilter: 'blur(12px)',
            position: 'sticky',
            top: 0,
            zIndex: 100
        }}>
            <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none', color: 'white' }}>
                    <div style={{
                        width: '32px',
                        height: '32px',
                        background: 'linear-gradient(135deg, var(--accent-cyan), #00ff94)',
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.1rem',
                        fontWeight: 700,
                        color: '#000'
                    }}>
                        CP
                    </div>
                    <span style={{ 
                        fontSize: '1.25rem', 
                        fontWeight: 700,
                        letterSpacing: '-0.02em'
                    }}>
                        CryptoPulse
                    </span>
                    {/* Section indicator */}
                    {isEnterprise && (
                        <span style={{
                            fontSize: '0.7rem',
                            fontFamily: 'var(--font-mono)',
                            color: 'var(--accent-cyan)',
                            background: 'rgba(0, 180, 255, 0.1)',
                            border: '1px solid rgba(0, 180, 255, 0.25)',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            letterSpacing: '0.04em',
                            marginLeft: '0.25rem'
                        }}>
                            ENTERPRISE
                        </span>
                    )}
                </Link>

                {/* Citizen Navigation (Default) */}
                {!isEnterprise && (
                    <nav style={{ display: 'flex', gap: '1.75rem', alignItems: 'center' }}>
                        <Link to="/leaderboard" style={navLinkStyle('/leaderboard')}>
                            Leaderboard
                        </Link>
                        <Link to="/methodology" style={navLinkStyle('/methodology')}>
                            How It Works
                        </Link>
                        <Link to="/threat-intelligence" style={{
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
                                background: 'rgba(0, 180, 255, 0.1)',
                                border: '1px solid rgba(0, 180, 255, 0.3)',
                                borderRadius: '6px',
                                color: 'var(--accent-cyan)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem',
                                fontWeight: 500
                            }}
                        >
                            <Building2 size={15} /> Enterprise Scan
                        </Link>
                        <LanguageToggle />
                        {user ? (
                          <button onClick={() => signOut()} style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: 6, padding: '0.4rem 0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem' }}>
                            {t('nav.logout')}
                          </button>
                        ) : (
                          <Link to="/login" style={{ padding: '0.4rem 0.8rem', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 6, color: '#c4b5fd', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 500 }}>
                            {t('nav.login')}
                          </Link>
                        )}
                    </nav>
                )}

                {/* Enterprise/CISO Navigation */}
                {isEnterprise && (
                    <nav style={{ display: 'flex', gap: '1.75rem', alignItems: 'center' }}>
                        <Link to="/enterprise" style={navLinkStyle('/enterprise')}>
                            New Scan
                        </Link>
                        {user && (
                            <Link to="/dashboard" style={{
                                ...navLinkStyle('/dashboard'),
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                            }}>
                                <LayoutDashboard size={15} /> Dashboard
                            </Link>
                        )}
                        <Link to="/pricing" style={navLinkStyle('/pricing')}>
                            Pricing
                        </Link>
                        <Link to="/methodology" style={navLinkStyle('/methodology')}>
                            Methodology
                        </Link>
                        <Link to="/threat-intelligence" style={{
                            ...navLinkStyle('/threat-intelligence'),
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                        }}>
                            <Shield size={15} /> Threat Intel
                        </Link>
                        <Link to="/settings" style={{
                            ...navLinkStyle('/settings'),
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                        }}>
                            <Settings size={15} /> Settings
                        </Link>
                        <Link
                            to="/"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                color: 'var(--text-muted)',
                                textDecoration: 'none',
                                fontSize: '0.85rem',
                                opacity: 0.8,
                                transition: 'opacity 0.15s',
                            }}
                        >
                            <Users size={14} /> Public Portal
                        </Link>
                        <LanguageToggle />
                        {user ? (
                          <button onClick={() => signOut()} style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: 6, padding: '0.4rem 0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem' }}>
                            {t('nav.logout')}
                          </button>
                        ) : (
                          <Link to="/login" style={{ padding: '0.4rem 0.8rem', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 6, color: '#c4b5fd', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 500 }}>
                            {t('nav.login')}
                          </Link>
                        )}
                    </nav>
                )}
            </div>
        </header>
    );
}
