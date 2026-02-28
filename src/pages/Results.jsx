import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000';

const TIER_CONFIG = {
    'migration-ready': { color: '#00ff94', label: 'Migration-Ready', bg: 'rgba(0, 255, 148, 0.1)' },
    'moderate': { color: '#f59e0b', label: 'Migration-Possible', bg: 'rgba(245, 158, 11, 0.1)' },
    'challenging': { color: '#f97316', label: 'Migration-Challenging', bg: 'rgba(249, 115, 22, 0.1)' },
    'at-risk': { color: '#ef4444', label: 'Migration-At-Risk', bg: 'rgba(239, 68, 68, 0.1)' },
    'critical': { color: '#dc2626', label: 'Critical', bg: 'rgba(220, 38, 38, 0.1)' },
};

function getTier(qms) {
    if (qms >= 80) return 'migration-ready';
    if (qms >= 60) return 'moderate';
    if (qms >= 40) return 'challenging';
    if (qms >= 20) return 'at-risk';
    return 'critical';
}

export default function Results() {
    const { scanId } = useParams();
    const [searchParams] = useSearchParams();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const domain = searchParams.get('domain') || 'example.com';

    useEffect(() => {
        // Fetch REAL results from backend
        const fetchResults = async () => {
            try {
                const response = await fetch(`${API_BASE}/api/results/${scanId}`);
                if (response.ok) {
                    const result = await response.json();
                    setData(result);
                } else if (response.status === 404) {
                    setError('Scan results not found. The scan may still be in progress.');
                } else {
                    setError(`Failed to load results (status ${response.status})`);
                }
            } catch (err) {
                setError('Could not connect to the backend server. Make sure it is running on port 8000.');
            } finally {
                setLoading(false);
            }
        };

        fetchResults();
    }, [scanId]);

    if (loading || !data) {
        return (
            <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
                <div style={{ color: 'var(--text-secondary)' }}>
                    {error ? (
                        <div>
                            <div style={{ color: '#ef4444', marginBottom: '1rem' }}>⚠ {error}</div>
                            <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                                ← Run a new scan
                            </Link>
                        </div>
                    ) : (
                        'Loading real scan results...'
                    )}
                </div>
            </div>
        );
    }

    const bankTier = getTier(data.bankQms);
    const ecosystemTier = getTier(data.ecosystemQms);
    const bankTierConfig = TIER_CONFIG[bankTier];
    const ecosystemTierConfig = TIER_CONFIG[ecosystemTier];

    return (
        <div className="container" style={{ padding: '2rem 24px 4rem' }}>
            
            {/* Header */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: '2rem',
                flexWrap: 'wrap',
                gap: '1rem'
            }}>
                <div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                        {data.domain}
                    </h1>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontFamily: 'var(--font-mono)' }}>
                        Scanned {data.scanDate ? new Date(data.scanDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A'} · ID: {data.scanId || scanId} · Source: {data.source || 'real_scan'}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <Link
                        to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                        style={{
                            padding: '0.625rem 1.25rem',
                            background: 'var(--accent-cyan)',
                            color: '#000',
                            textDecoration: 'none',
                            borderRadius: '8px',
                            fontWeight: 600,
                            fontSize: '0.85rem'
                        }}
                    >
                        ↓ Download Report
                    </Link>
                </div>
            </div>

            {/* Main 4-Quadrant Grid */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(2, 1fr)', 
                gap: '1.5rem',
                marginBottom: '2rem'
            }}>
                
                {/* Quadrant 1: Bank QMS */}
                <div style={{
                    padding: '2rem',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px'
                }}>
                    <div style={{ 
                        color: 'var(--text-muted)', 
                        fontSize: '0.75rem', 
                        fontFamily: 'var(--font-mono)',
                        marginBottom: '1.5rem',
                        letterSpacing: '0.05em'
                    }}>
                        BANK QMS
                    </div>
                    <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ 
                            fontSize: '4rem', 
                            fontWeight: 700, 
                            color: bankTierConfig.color,
                            lineHeight: 1
                        }}>
                            {data.bankQms}
                        </div>
                        <div style={{ 
                            width: '80%', 
                            height: '8px', 
                            background: 'var(--bg-main)', 
                            borderRadius: '4px', 
                            overflow: 'hidden',
                            margin: '1rem auto'
                        }}>
                            <div style={{ 
                                width: `${data.bankQms}%`, 
                                height: '100%', 
                                background: bankTierConfig.color,
                                borderRadius: '4px'
                            }}></div>
                        </div>
                        <div style={{ 
                            color: bankTierConfig.color,
                            fontWeight: 600,
                            fontSize: '1rem'
                        }}>
                            {bankTier === 'moderate' ? '🟡' : bankTier === 'critical' ? '⛔' : '🟠'} {bankTierConfig.label}
                        </div>
                    </div>
                    <p style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.9rem', 
                        textAlign: 'center',
                        lineHeight: 1.5
                    }}>
                        {data.endpoints?.total || 0} endpoints scanned · {data.endpoints?.successful || data.endpoints?.total || 0} successful
                    </p>
                </div>

                {/* Quadrant 2: Ecosystem QMS - With "READ THIS" arrow */}
                <div style={{
                    padding: '2rem',
                    background: 'var(--bg-surface)',
                    border: '2px solid rgba(239, 68, 68, 0.4)',
                    borderRadius: '16px',
                    position: 'relative'
                }}>
                    {/* READ THIS arrow */}
                    <div style={{
                        position: 'absolute',
                        top: '1rem',
                        right: '1rem',
                        color: '#ef4444',
                        fontSize: '0.7rem',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        animation: 'pulse 2s infinite'
                    }}>
                        ◄ READ THIS
                    </div>
                    
                    <div style={{ 
                        color: 'var(--text-muted)', 
                        fontSize: '0.75rem', 
                        fontFamily: 'var(--font-mono)',
                        marginBottom: '1.5rem',
                        letterSpacing: '0.05em'
                    }}>
                        ECOSYSTEM QMS
                    </div>
                    <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ 
                            fontSize: '4rem', 
                            fontWeight: 700, 
                            color: ecosystemTierConfig.color,
                            lineHeight: 1
                        }}>
                            {data.ecosystemQms}
                        </div>
                        <div style={{ 
                            width: '80%', 
                            height: '8px', 
                            background: 'var(--bg-main)', 
                            borderRadius: '4px', 
                            overflow: 'hidden',
                            margin: '1rem auto'
                        }}>
                            <div style={{ 
                                width: `${data.ecosystemQms}%`, 
                                height: '100%', 
                                background: ecosystemTierConfig.color,
                                borderRadius: '4px'
                            }}></div>
                        </div>
                        <div style={{ 
                            color: ecosystemTierConfig.color,
                            fontWeight: 600,
                            fontSize: '1rem'
                        }}>
                            🔴 {ecosystemTierConfig.label}
                        </div>
                    </div>
                    <p style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.9rem', 
                        textAlign: 'center',
                        lineHeight: 1.5
                    }}>
                        ⚠️ <strong>{data.bankQms - data.ecosystemQms} points weaker</strong> than your own infrastructure.<br/>
                        The risk is in your vendor chain, not you.
                    </p>
                </div>

                {/* Quadrant 3: Confidentiality Horizon */}
                <div style={{
                    padding: '2rem',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px'
                }}>
                    <div style={{ 
                        color: 'var(--text-muted)', 
                        fontSize: '0.75rem', 
                        fontFamily: 'var(--font-mono)',
                        marginBottom: '1.5rem',
                        letterSpacing: '0.05em'
                    }}>
                        CONFIDENTIALITY HORIZON
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {[
                            { label: 'Loan signatures', key: 'loanSignatures', icon: '⛔' },
                            { label: 'KYC documents', key: 'kycDocuments', icon: '🔴' },
                            { label: 'UPI transactions', key: 'upiTransactions', icon: '🔴' },
                            { label: 'Session keys', key: 'sessionKeys', icon: '✅' },
                        ].map(item => {
                            const horizon = data.confidentialityHorizon?.[item.key];
                            // Handle both {status, year} object and plain value formats
                            const isSafe = horizon === 'SAFE' || horizon?.status === 'SAFE';
                            const displayValue = isSafe ? 'SAFE' : (horizon?.year || horizon || '—');
                            const displayIcon = isSafe ? '✅' : item.icon;
                            
                            return (
                                <div 
                                    key={item.label}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '0.75rem 0',
                                        borderBottom: '1px solid var(--border-color)'
                                    }}
                                >
                                    <span style={{ 
                                        color: 'var(--text-primary)', 
                                        fontSize: '0.9rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem'
                                    }}>
                                        {displayIcon} {item.label}
                                    </span>
                                    <span style={{ 
                                        color: isSafe ? '#00ff94' : '#ef4444',
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.9rem',
                                        fontWeight: 600
                                    }}>
                                        {displayValue}
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    <div style={{
                        marginTop: '1rem',
                        padding: '0.75rem',
                        background: data.hndlStatus === 'OPEN' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 255, 148, 0.1)',
                        borderRadius: '8px',
                        textAlign: 'center'
                    }}>
                        <span style={{ 
                            color: data.hndlStatus === 'OPEN' ? '#ef4444' : '#00ff94', 
                            fontWeight: 600, 
                            fontSize: '0.85rem' 
                        }}>
                            HNDL window: {data.hndlStatus === 'OPEN' ? '⛔ OPEN NOW' : '✅ MONITORED'}
                        </span>
                    </div>
                </div>

                {/* Quadrant 4: Critical Finding */}
                <div style={{
                    padding: '2rem',
                    background: 'rgba(220, 38, 38, 0.05)',
                    border: '1px solid rgba(220, 38, 38, 0.3)',
                    borderRadius: '16px'
                }}>
                    <div style={{ 
                        color: 'var(--text-muted)', 
                        fontSize: '0.75rem', 
                        fontFamily: 'var(--font-mono)',
                        marginBottom: '1.5rem',
                        letterSpacing: '0.05em'
                    }}>
                        ⛔ CRITICAL FINDING
                    </div>
                    
                    <div style={{ marginBottom: '1.5rem' }}>
                        <h3 style={{ 
                            color: 'var(--text-primary)', 
                            fontSize: '1.1rem', 
                            fontWeight: 600,
                            marginBottom: '0.5rem'
                        }}>
                            {data.vendors?.[0]?.name || 'No critical vendor found'}
                        </h3>
                        {data.vendors?.[0] && (
                            <>
                                <div style={{ color: '#ef4444', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem' }}>
                                    QMS: {data.vendors[0].qms} — {getTier(data.vendors[0].qms).toUpperCase()}
                                </div>
                                <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                    Role: {data.vendors[0].role || 'Third-party Service'}
                                </div>
                            </>
                        )}
                    </div>

                    <div style={{ 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '0.5rem',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)'
                    }}>
                        {data.vendors?.[0] && (
                            <>
                                <div>● Role: <strong>{data.vendors[0].role}</strong></div>
                                <div>● {data.vendors[0].endpoint_count || 0} endpoints scanned</div>
                            </>
                        )}
                        {data.threatAttributions?.[0] && (
                            <div>● Threat actor match: <strong>{data.threatAttributions[0].actor}</strong></div>
                        )}
                        {data.deprecatedFeatures?.length > 0 && (
                            <div>● Deprecated: <strong>{data.deprecatedFeatures.slice(0, 2).join(', ')}</strong></div>
                        )}
                    </div>
                </div>
            </div>

            {/* Action Buttons */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'center', 
                gap: '1rem',
                flexWrap: 'wrap',
                marginBottom: '2rem'
            }}>
                <Link 
                    to={`/ecosystem/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500
                    }}
                >
                    Ecosystem Graph
                </Link>
                <Link 
                    to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500
                    }}
                >
                    Migration Roadmap
                </Link>
                <Link 
                    to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500
                    }}
                >
                    Full CBOM
                </Link>
                <Link 
                    to={`/presentation/${scanId}`}
                    style={{
                        padding: '0.875rem 1.5rem',
                        background: 'rgba(0, 180, 255, 0.1)',
                        border: '1px solid rgba(0, 180, 255, 0.3)',
                        borderRadius: '8px',
                        color: 'var(--accent-cyan)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500
                    }}
                >
                    📊 Board Presentation
                </Link>
            </div>

            {/* Locked Features Teaser */}
            <div style={{
                padding: '1.5rem',
                background: 'var(--bg-surface)',
                border: '1px dashed var(--border-color)',
                borderRadius: '12px',
                opacity: 0.7
            }}>
                <div style={{ 
                    color: 'var(--text-muted)', 
                    fontSize: '0.8rem', 
                    textAlign: 'center',
                    marginBottom: '1rem'
                }}>
                    ── LOCKED — Sign up to access ──
                </div>
                <div style={{ 
                    display: 'flex', 
                    justifyContent: 'center', 
                    gap: '2rem',
                    flexWrap: 'wrap'
                }}>
                    {['Continuous Monitoring', 'Jira Integration', 'Drift History'].map(feature => (
                        <span 
                            key={feature}
                            style={{ 
                                color: 'var(--text-muted)', 
                                fontSize: '0.85rem',
                                filter: 'blur(1px)'
                            }}
                        >
                            {feature}
                        </span>
                    ))}
                </div>
                <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                    <Link 
                        to="/pricing"
                        style={{
                            color: 'var(--accent-cyan)',
                            textDecoration: 'none',
                            fontSize: '0.9rem',
                            fontWeight: 500
                        }}
                    >
                        Upgrade to Professional →
                    </Link>
                </div>
            </div>
        </div>
    );
}
