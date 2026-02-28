import { Link, useLocation } from 'react-router-dom';
import LanguageToggle from './LanguageToggle';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function Header() {
    const location = useLocation();
    const { user, signOut, configured } = useAuth();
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
                </Link>

                {/* Citizen Navigation (Default) */}
                {!isEnterprise && (
                    <nav style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                        <Link 
                            to="/leaderboard" 
                            style={{ 
                                color: location.pathname === '/leaderboard' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem',
                                fontWeight: location.pathname === '/leaderboard' ? 500 : 400
                            }}
                        >
                            Leaderboard
                        </Link>
                        <Link 
                            to="/methodology" 
                            style={{ 
                                color: location.pathname === '/methodology' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem' 
                            }}
                        >
                            How It Works
                        </Link>
                        <Link 
                            to="/enterprise" 
                            style={{ 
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
                            For Banks →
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
                    <nav style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                        <Link 
                            to="/enterprise" 
                            style={{ 
                                color: location.pathname === '/enterprise' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem',
                                fontWeight: location.pathname === '/enterprise' ? 500 : 400
                            }}
                        >
                            New Scan
                        </Link>
                        <Link 
                            to="/pricing" 
                            style={{ 
                                color: location.pathname === '/pricing' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem' 
                            }}
                        >
                            Pricing
                        </Link>
                        <Link 
                            to="/methodology" 
                            style={{ 
                                color: location.pathname === '/methodology' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem' 
                            }}
                        >
                            Methodology
                        </Link>
                        <Link 
                            to="/settings" 
                            style={{ 
                                color: location.pathname === '/settings' ? 'var(--text-primary)' : 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.9rem' 
                            }}
                        >
                            ⚙️ Settings
                        </Link>
                        <Link 
                            to="/" 
                            style={{ 
                                color: 'var(--text-secondary)', 
                                textDecoration: 'none', 
                                fontSize: '0.85rem' 
                            }}
                        >
                            ← Citizen Portal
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
