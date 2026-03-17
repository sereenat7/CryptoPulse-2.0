import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import EnterpriseSidebar from './EnterpriseSidebar';
import LanguageToggle from './LanguageToggle';
import { useAuth } from '../contexts/AuthContext';

const routeTitles = {
    '/enterprise': 'New Scan',
    '/dashboard': 'Dashboard',
    '/settings': 'Settings',
    '/threat-intelligence': 'Threat Intelligence',
    '/methodology': 'Methodology',
    '/api-docs': 'API Documentation',
    '/pricing': 'Pricing',
};

function getPageTitle(pathname) {
    // Exact match first
    if (routeTitles[pathname]) return routeTitles[pathname];
    // Pattern matches
    if (pathname.startsWith('/results/')) return 'Scan Results';
    if (pathname.startsWith('/scan/')) return 'Scanning';
    if (pathname.startsWith('/ecosystem/')) return 'Ecosystem Graph';
    if (pathname.startsWith('/reports/')) return 'Reports';
    return 'Enterprise';
}

export default function EnterpriseLayout() {
    const location = useLocation();
    const { user } = useAuth();
    const [lastScanMinutes, setLastScanMinutes] = useState(2);
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const interval = setInterval(() => {
            setLastScanMinutes(prev => (prev >= 5 ? 1 : prev + 1));
        }, 60000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 300);
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const pageTitle = getPageTitle(location.pathname);

    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-main)' }}>
            <EnterpriseSidebar />

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh', overflow: 'hidden' }}>
                {/* Slim top bar */}
                <header style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.6rem 1.5rem',
                    background: '#111111',
                    borderBottom: '4px solid #000000',
                    position: 'sticky',
                    top: 0,
                    zIndex: 40,
                }}>
                    {/* Left: Page title */}
                    <h1 style={{
                        fontSize: '1rem',
                        fontFamily: "'Anton', 'Bebas Neue', sans-serif",
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        letterSpacing: '0.02em',
                        color: '#F8F8F2',
                        margin: 0,
                    }}>
                        {pageTitle}
                    </h1>

                    {/* Center: Status */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1.25rem',
                        fontSize: '0.7rem',
                        fontFamily: 'var(--font-mono)',
                        color: '#888888',
                    }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{
                                width: 7, height: 7, borderRadius: '50%',
                                background: '#00FF85', display: 'inline-block',
                            }} />
                            <span style={{ color: '#00FF85', fontWeight: 700 }}>LIVE</span>
                        </span>
                        <span>20 Banks Tracked</span>
                        <span>Last Scan: <span style={{ color: '#00FF85' }}>{lastScanMinutes}m ago</span></span>
                    </div>

                    {/* Right: Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <LanguageToggle />
                        {user && (
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: '0.5rem',
                                padding: '0.3rem 0.7rem',
                                background: '#1A1A1A',
                                border: '2px solid #333333',
                                borderRadius: '6px',
                                fontSize: '0.7rem',
                                fontFamily: 'var(--font-mono)',
                                color: '#BDBDBD',
                            }}>
                                <div style={{
                                    width: 24, height: 24, borderRadius: '6px',
                                    background: '#8B5CF6', border: '2px solid #000000',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '0.6rem', fontWeight: 800, color: '#FFFFFF',
                                }}>
                                    {user.email?.[0]?.toUpperCase() || 'U'}
                                </div>
                                {user.email?.split('@')[0] || 'User'}
                            </div>
                        )}
                    </div>
                </header>

                {/* Yellow accent stripe */}
                <div style={{ height: '4px', background: '#FFD400' }} />

                {/* Main content */}
                <main style={{
                    flex: 1,
                    padding: '1.5rem',
                    overflowY: 'auto',
                }}>
                    <Outlet />
                </main>

                {/* Scroll to top */}
                {showScrollTop && (
                    <button
                        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                        aria-label="Scroll to top"
                        style={{
                            position: 'fixed',
                            bottom: '2rem',
                            right: '2rem',
                            width: 48,
                            height: 48,
                            borderRadius: '8px',
                            background: '#FFD400',
                            border: '3px solid #000000',
                            color: '#111111',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.2rem',
                            fontWeight: 900,
                            zIndex: 90,
                            boxShadow: '4px 4px 0px #000000',
                            transition: 'transform 0.12s ease, box-shadow 0.12s ease',
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.transform = 'translate(2px, 2px)';
                            e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.transform = 'translate(0, 0)';
                            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
                        }}
                    >
                        &#8593;
                    </button>
                )}
            </div>
        </div>
    );
}
