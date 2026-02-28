import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';

// Mock scan results data generator
function generateScanResults(domain) {
    const baseQms = Math.floor(Math.random() * 30) + 50; // 50-80
    const ecosystemQms = baseQms - Math.floor(Math.random() * 20) - 15; // 15-35 points lower
    
    return {
        domain,
        scanId: `CP-2026-${Math.floor(Math.random() * 9000) + 1000}`,
        scanDate: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
        bankQms: baseQms,
        ecosystemQms: Math.max(ecosystemQms, 15),
        endpoints: {
            total: 412,
            api: 89,
            web: 300,
            legacy: 23
        },
        tlsVersions: {
            tls13: 35,
            tls12: 62,
            tls11: 3
        },
        keyAlgorithms: {
            rsa2048: 68,
            rsa4096: 12,
            ecdsaP384: 20
        },
        vendors: [
            { name: 'OTP-Gateway-X', qms: 18, tier: 'critical', sharedBanks: 6, role: 'Authentication' },
            { name: 'KYC Provider Y', qms: 34, tier: 'at-risk', sharedBanks: 4, role: 'Identity Verification' },
            { name: 'Payment Switch Z', qms: 52, tier: 'challenging', sharedBanks: 3, role: 'Payment Processing' },
        ],
        confidentialityHorizon: {
            loanSignatures: 2029,
            kycDocuments: 2031,
            upiTransactions: 2031,
            sessionKeys: 'SAFE'
        },
        hndlStatus: 'OPEN'
    };
}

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

    // Extract domain from query param or scanId
    const domainFromParam = searchParams.get('domain');
    const domain = domainFromParam || scanId?.split('-').slice(0, -1).join('.').replace(/-/g, '.') || 'example.com';

    useEffect(() => {
        // Simulate API call
        setTimeout(() => {
            setData(generateScanResults(domain));
            setLoading(false);
        }, 500);
    }, [domain]);

    if (loading || !data) {
        return (
            <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
                <div style={{ color: 'var(--text-secondary)' }}>Loading scan results...</div>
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
                        Scanned {data.scanDate} · ID: {data.scanId}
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
                        Your own systems can migrate in ~18 months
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
                            { label: 'Loan signatures', year: data.confidentialityHorizon.loanSignatures, icon: '⛔' },
                            { label: 'KYC documents', year: data.confidentialityHorizon.kycDocuments, icon: '🔴' },
                            { label: 'UPI transactions', year: data.confidentialityHorizon.upiTransactions, icon: '🔴' },
                            { label: 'Session keys', year: data.confidentialityHorizon.sessionKeys, icon: '✅' },
                        ].map(item => (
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
                                    {item.icon} {item.label}
                                </span>
                                <span style={{ 
                                    color: item.year === 'SAFE' ? '#00ff94' : '#ef4444',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.9rem',
                                    fontWeight: 600
                                }}>
                                    {item.year}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div style={{
                        marginTop: '1rem',
                        padding: '0.75rem',
                        background: 'rgba(239, 68, 68, 0.1)',
                        borderRadius: '8px',
                        textAlign: 'center'
                    }}>
                        <span style={{ color: '#ef4444', fontWeight: 600, fontSize: '0.85rem' }}>
                            HNDL window: ⛔ OPEN NOW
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
                            {data.vendors[0].name}
                        </h3>
                        <div style={{ color: '#ef4444', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem' }}>
                            QMS: {data.vendors[0].qms} — CRITICAL
                        </div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                            RSA-2048 / TLS 1.2
                        </div>
                    </div>

                    <div style={{ 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '0.5rem',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)'
                    }}>
                        <div>● Used by <strong>{data.vendors[0].sharedBanks} Indian banks</strong></div>
                        <div>● Auth tokens harvestable <strong>NOW</strong></div>
                        <div>● Salt Typhoon profile match</div>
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
