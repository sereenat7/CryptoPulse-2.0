import { useState, useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
    Search, LayoutDashboard, BarChart3, Network, FileText,
    Shield, BookOpen, Code, Settings, Users, ChevronsLeft,
    ChevronsRight, LogOut, Zap
} from 'lucide-react';

const SIDEBAR_COLLAPSED_KEY = 'cp-sidebar-collapsed';

export default function EnterpriseSidebar() {
    const location = useLocation();
    const { user, signOut } = useAuth();
    const [collapsed, setCollapsed] = useState(() => {
        try { return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'; }
        catch { return false; }
    });

    // Extract scanId from URL if present
    const scanIdMatch = location.pathname.match(/\/(results|scan|ecosystem|reports)\/([^/]+)/);
    const currentScanId = scanIdMatch ? scanIdMatch[2] : null;

    useEffect(() => {
        try { localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed); }
        catch { /* ignore */ }
    }, [collapsed]);

    const isActive = (path) => {
        if (path === '/enterprise') return location.pathname === '/enterprise';
        if (path === '/dashboard') return location.pathname === '/dashboard';
        return location.pathname.startsWith(path);
    };

    const sidebarWidth = collapsed ? 64 : 260;

    const navGroups = [
        {
            label: 'Scanning',
            items: [
                { icon: Search, label: 'New Scan', path: '/enterprise' },
                { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
            ]
        },
        {
            label: 'Analysis',
            items: [
                ...(currentScanId ? [
                    { icon: BarChart3, label: 'Results', path: `/results/${currentScanId}` },
                    { icon: Network, label: 'Ecosystem', path: `/ecosystem/${currentScanId}` },
                    { icon: FileText, label: 'Reports', path: `/reports/${currentScanId}` },
                ] : [
                    { icon: BarChart3, label: 'Results', path: null, disabled: true },
                    { icon: Network, label: 'Ecosystem', path: null, disabled: true },
                    { icon: FileText, label: 'Reports', path: null, disabled: true },
                ]),
            ]
        },
        {
            label: 'Intelligence',
            items: [
                { icon: Shield, label: 'Threat Intel', path: '/threat-intelligence' },
                { icon: BookOpen, label: 'Methodology', path: '/methodology' },
                { icon: Code, label: 'API Docs', path: '/api-docs' },
            ]
        },
    ];

    const bottomItems = [
        { icon: Settings, label: 'Settings', path: '/settings' },
        { icon: Users, label: 'Public Portal', path: '/' },
    ];

    const itemStyle = (path, disabled) => ({
        display: 'flex',
        alignItems: 'center',
        gap: collapsed ? 0 : '0.65rem',
        justifyContent: collapsed ? 'center' : 'flex-start',
        padding: collapsed ? '0.55rem' : '0.55rem 0.85rem',
        borderRadius: '8px',
        textDecoration: 'none',
        fontSize: '0.85rem',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.02em',
        color: disabled ? '#AAAAAA' : isActive(path) ? '#111111' : '#555555',
        background: isActive(path) ? '#FFD400' : 'transparent',
        border: isActive(path) ? '3px solid #000000' : '3px solid transparent',
        boxShadow: isActive(path) ? '3px 3px 0px #000000' : 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background 0.1s ease, transform 0.1s ease, box-shadow 0.1s ease',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
    });

    const handleHover = (e, path, disabled) => {
        if (disabled || isActive(path)) return;
        e.currentTarget.style.background = '#FFD400';
        e.currentTarget.style.color = '#111111';
    };

    const handleLeave = (e, path, disabled) => {
        if (disabled || isActive(path)) return;
        e.currentTarget.style.background = 'transparent';
        e.currentTarget.style.color = '#555555';
    };

    return (
        <aside style={{
            width: sidebarWidth,
            minWidth: sidebarWidth,
            height: '100vh',
            position: 'sticky',
            top: 0,
            background: '#F5F1E8',
            borderRight: '4px solid #000000',
            display: 'flex',
            flexDirection: 'column',
            transition: 'width 0.2s ease, min-width 0.2s ease',
            zIndex: 50,
            overflow: 'hidden',
        }}>
            {/* Logo */}
            <Link to="/enterprise" style={{
                display: 'flex',
                alignItems: 'center',
                gap: collapsed ? 0 : '0.6rem',
                justifyContent: collapsed ? 'center' : 'flex-start',
                padding: collapsed ? '1rem 0.5rem' : '1rem 1.25rem',
                borderBottom: '4px solid #000000',
                textDecoration: 'none',
                color: '#111111',
            }}>
                <div style={{
                    width: '36px',
                    height: '36px',
                    minWidth: '36px',
                    background: '#FFD400',
                    border: '3px solid #000000',
                    boxShadow: '3px 3px 0px #000000',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1rem',
                    fontWeight: 900,
                    color: '#111111',
                }}>
                    CP
                </div>
                {!collapsed && (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{
                            fontSize: '1.15rem',
                            fontWeight: 900,
                            fontFamily: "'Anton', 'Bebas Neue', sans-serif",
                            lineHeight: 1.1,
                            color: '#111111',
                        }}>
                            CryptoPulse
                        </span>
                        <span style={{
                            fontSize: '0.55rem',
                            color: '#888888',
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            fontFamily: 'var(--font-mono)',
                        }}>
                            Enterprise
                        </span>
                    </div>
                )}
            </Link>

            {/* Navigation groups */}
            <nav style={{
                flex: 1,
                padding: collapsed ? '0.75rem 0.5rem' : '0.75rem',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
            }}>
                {navGroups.map(group => (
                    <div key={group.label} style={{ marginBottom: '0.25rem' }}>
                        {!collapsed && (
                            <div style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                color: '#888888',
                                textTransform: 'uppercase',
                                letterSpacing: '0.1em',
                                padding: '0.5rem 0.85rem 0.25rem',
                                fontFamily: 'var(--font-mono)',
                            }}>
                                {group.label}
                            </div>
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            {group.items.map(item => {
                                const IconComp = item.icon;
                                if (item.disabled) {
                                    return (
                                        <div
                                            key={item.label}
                                            style={itemStyle(item.path, true)}
                                            title={collapsed ? `${item.label} (run a scan first)` : undefined}
                                        >
                                            <IconComp size={18} />
                                            {!collapsed && <span>{item.label}</span>}
                                        </div>
                                    );
                                }
                                return (
                                    <Link
                                        key={item.label}
                                        to={item.path}
                                        style={itemStyle(item.path, false)}
                                        title={collapsed ? item.label : undefined}
                                        onMouseEnter={e => handleHover(e, item.path, false)}
                                        onMouseLeave={e => handleLeave(e, item.path, false)}
                                    >
                                        <IconComp size={18} />
                                        {!collapsed && <span>{item.label}</span>}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </nav>

            {/* Bottom section */}
            <div style={{
                borderTop: '3px solid #000000',
                padding: collapsed ? '0.5rem' : '0.5rem 0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
            }}>
                {/* LIVE indicator */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: collapsed ? 0 : '0.5rem',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    padding: collapsed ? '0.4rem' : '0.4rem 0.85rem',
                    marginBottom: '0.25rem',
                }}>
                    <div style={{
                        width: 8, height: 8, borderRadius: '50%',
                        background: '#00FF85', border: '2px solid #000000',
                        flexShrink: 0,
                    }} />
                    {!collapsed && (
                        <span style={{
                            fontSize: '0.65rem', fontFamily: 'var(--font-mono)',
                            color: '#888888', fontWeight: 600, textTransform: 'uppercase',
                        }}>
                            System Operational
                        </span>
                    )}
                </div>

                {bottomItems.map(item => {
                    const IconComp = item.icon;
                    return (
                        <Link
                            key={item.label}
                            to={item.path}
                            style={itemStyle(item.path, false)}
                            title={collapsed ? item.label : undefined}
                            onMouseEnter={e => handleHover(e, item.path, false)}
                            onMouseLeave={e => handleLeave(e, item.path, false)}
                        >
                            <IconComp size={18} />
                            {!collapsed && <span>{item.label}</span>}
                        </Link>
                    );
                })}

                {/* Logout */}
                {user && (
                    <button
                        onClick={() => signOut()}
                        style={{
                            ...itemStyle(null, false),
                            background: 'transparent',
                            color: '#FF4D4D',
                            border: '3px solid transparent',
                            boxShadow: 'none',
                            fontFamily: 'var(--font-sans)',
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.background = '#FF4D4D';
                            e.currentTarget.style.color = '#FFFFFF';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = '#FF4D4D';
                        }}
                    >
                        <LogOut size={18} />
                        {!collapsed && <span>Logout</span>}
                    </button>
                )}

                {/* Collapse toggle */}
                <button
                    onClick={() => setCollapsed(c => !c)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: collapsed ? 'center' : 'flex-start',
                        gap: collapsed ? 0 : '0.65rem',
                        padding: collapsed ? '0.55rem' : '0.55rem 0.85rem',
                        background: '#111111',
                        color: '#F5F1E8',
                        border: '3px solid #000000',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        marginTop: '0.25rem',
                        transition: 'transform 0.1s ease, box-shadow 0.1s ease',
                        boxShadow: '3px 3px 0px #000000',
                        width: '100%',
                    }}
                    onMouseEnter={e => {
                        e.currentTarget.style.transform = 'translate(2px, 2px)';
                        e.currentTarget.style.boxShadow = '1px 1px 0px #000000';
                    }}
                    onMouseLeave={e => {
                        e.currentTarget.style.transform = 'translate(0, 0)';
                        e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
                    }}
                >
                    {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
                    {!collapsed && <span>Collapse</span>}
                </button>
            </div>
        </aside>
    );
}
