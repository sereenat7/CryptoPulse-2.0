import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000';

const TIER_CONFIG = {
    'migration-ready': { color: '#00ff94', label: 'Migration-Ready', bg: 'rgba(0, 255, 148, 0.1)', icon: '✅' },
    'moderate':        { color: '#f59e0b', label: 'Migration-Possible', bg: 'rgba(245, 158, 11, 0.1)', icon: '🟡' },
    'challenging':     { color: '#f97316', label: 'Migration-Challenging', bg: 'rgba(249, 115, 22, 0.1)', icon: '🟠' },
    'at-risk':         { color: '#ef4444', label: 'Migration-At-Risk', bg: 'rgba(239, 68, 68, 0.1)', icon: '🔴' },
    'critical':        { color: '#dc2626', label: 'Critical', bg: 'rgba(220, 38, 38, 0.1)', icon: '⛔' },
};

const LAYER_LABELS = {
    protocol_security: 'Protocol Security',
    algorithm_strength: 'Algorithm Strength',
    certificate_lifecycle: 'Certificate Lifecycle',
    cipher_hygiene: 'Cipher Hygiene',
    crypto_agility: 'Crypto Agility',
    pqc_adoption: 'PQC Adoption',
};

const LAYER_WEIGHTS = {
    protocol_security: 25,
    algorithm_strength: 25,
    certificate_lifecycle: 20,
    cipher_hygiene: 15,
    crypto_agility: 10,
    pqc_adoption: 5,
};

const STATUS_CONFIG = {
    CRITICAL: { color: '#dc2626', icon: '⛔', bg: 'rgba(220,38,38,0.1)' },
    WARNING:  { color: '#f97316', icon: '⚠️', bg: 'rgba(249,115,22,0.1)' },
    SAFE:     { color: '#00ff94', icon: '✅', bg: 'rgba(0,255,148,0.1)' },
    UNKNOWN:  { color: '#6b7280', icon: '❓', bg: 'rgba(107,114,128,0.1)' },
};

function getTier(qms) {
    if (qms >= 80) return 'migration-ready';
    if (qms >= 60) return 'moderate';
    if (qms >= 40) return 'challenging';
    if (qms >= 20) return 'at-risk';
    return 'critical';
}

/* ── Shared card style ── */
const cardStyle = {
    padding: '1.5rem',
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-color)',
    borderRadius: '16px',
};
const cardHeader = {
    color: 'var(--text-muted)',
    fontSize: '0.7rem',
    fontFamily: 'var(--font-mono)',
    marginBottom: '1rem',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
};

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
                
                {/* Quadrant 1: Bank QMS + Migration Band */}
                <div style={cardStyle}>
                    <div style={cardHeader}>BANK QMS</div>
                    <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                        <div style={{ 
                            fontSize: '3.5rem', 
                            fontWeight: 700, 
                            color: bankTierConfig.color,
                            lineHeight: 1
                        }}>
                            {data.bankQms}
                            {data.confidence && (
                                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                    {' '}±{data.confidence.margin}
                                </span>
                            )}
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
                            fontSize: '0.95rem'
                        }}>
                            {bankTierConfig.icon} {bankTierConfig.label}
                        </div>
                    </div>
                    {/* Migration Band */}
                    {data.migrationBand && (
                        <div style={{
                            marginTop: '0.75rem',
                            padding: '0.6rem',
                            background: bankTierConfig.bg,
                            borderRadius: '8px',
                            textAlign: 'center',
                            fontSize: '0.8rem',
                            color: 'var(--text-secondary)',
                            lineHeight: 1.5,
                        }}>
                            <strong style={{ color: bankTierConfig.color }}>
                                {data.migrationBand.migration_time}
                            </strong>
                            <br />
                            {data.migrationBand.description?.slice(0, 80)}
                        </div>
                    )}
                    {/* Confidence badge */}
                    {data.confidence && (
                        <div style={{
                            marginTop: '0.5rem',
                            textAlign: 'center',
                            fontSize: '0.7rem',
                            fontFamily: 'var(--font-mono)',
                            color: data.confidence.level === 'HIGH' ? '#00ff94' : data.confidence.level === 'MEDIUM' ? '#f59e0b' : '#ef4444',
                        }}>
                            {data.confidence.level} CONFIDENCE · {data.confidence.endpoint_count} endpoints · {data.confidence.data_source_count} sources
                        </div>
                    )}
                    <p style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.8rem', 
                        textAlign: 'center',
                        lineHeight: 1.5,
                        marginTop: '0.5rem',
                    }}>
                        {data.endpoints?.total || 0} endpoints scanned · {data.endpoints?.successful || 0} successful
                    </p>
                </div>

                {/* Quadrant 2: Ecosystem QMS with BIS Penalty */}
                <div style={{
                    ...cardStyle,
                    border: '2px solid rgba(239, 68, 68, 0.4)',
                    position: 'relative'
                }}>
                    <div style={{
                        position: 'absolute',
                        top: '1rem',
                        right: '1rem',
                        color: '#ef4444',
                        fontSize: '0.65rem',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        animation: 'pulse 2s infinite'
                    }}>
                        ◄ READ THIS
                    </div>
                    
                    <div style={cardHeader}>ECOSYSTEM QMS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— BIS PENALTY MODEL</span></div>
                    <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                        <div style={{ 
                            fontSize: '3.5rem', 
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
                            fontSize: '0.95rem'
                        }}>
                            {ecosystemTierConfig.icon} {ecosystemTierConfig.label}
                        </div>
                    </div>
                    {/* Penalty breakdown */}
                    {data.ecosystemPenalty > 0 && (
                        <div style={{
                            padding: '0.5rem',
                            background: 'rgba(239,68,68,0.08)',
                            borderRadius: '8px',
                            textAlign: 'center',
                            fontSize: '0.75rem',
                            fontFamily: 'var(--font-mono)',
                            color: '#ef4444',
                            marginBottom: '0.5rem',
                        }}>
                            Penalty: −{data.ecosystemPenalty} pts from {data.vendorCount} vendors
                        </div>
                    )}
                    <p style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.85rem', 
                        textAlign: 'center',
                        lineHeight: 1.5
                    }}>
                        ⚠️ <strong>{Math.abs(data.bankQms - data.ecosystemQms)} points weaker</strong> than your own infrastructure.<br/>
                        The risk is in your vendor chain.
                    </p>
                </div>

                {/* Quadrant 3: Confidentiality Horizon — Mosca per data class */}
                <div style={cardStyle}>
                    <div style={cardHeader}>CONFIDENTIALITY HORIZON <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— MOSCA'S THEOREM</span></div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {[
                            { label: 'Loan Signatures', key: 'loanSignatures', shelf: '20yr' },
                            { label: 'KYC Documents', key: 'kycDocuments', shelf: '7yr' },
                            { label: 'Transaction Records', key: 'transactionRecords', shelf: '7yr' },
                            { label: 'UPI Transactions', key: 'upiTransactions', shelf: '7yr' },
                            { label: 'Audit Logs', key: 'auditLogs', shelf: '7yr' },
                            { label: 'Session Keys', key: 'sessionKeys', shelf: '0yr' },
                        ].map(item => {
                            const horizon = data.confidentialityHorizon?.[item.key] || data.moscaPerDataClass?.[item.key];
                            const status = horizon?.status || (horizon === 'SAFE' ? 'SAFE' : 'UNKNOWN');
                            const sc = STATUS_CONFIG[status] || STATUS_CONFIG.UNKNOWN;
                            const displayYear = horizon?.year || horizon || '—';
                            
                            return (
                                <div 
                                    key={item.key}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '0.5rem 0.75rem',
                                        background: sc.bg,
                                        borderRadius: '6px',
                                    }}
                                >
                                    <span style={{ 
                                        color: 'var(--text-primary)', 
                                        fontSize: '0.8rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.4rem'
                                    }}>
                                        {sc.icon} {item.label}
                                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>({item.shelf})</span>
                                    </span>
                                    <span style={{ 
                                        color: sc.color,
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.8rem',
                                        fontWeight: 600
                                    }}>
                                        {status === 'SAFE' ? 'SAFE' : displayYear}
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    <div style={{
                        marginTop: '0.75rem',
                        padding: '0.6rem',
                        background: data.hndlStatus === 'OPEN' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 255, 148, 0.1)',
                        borderRadius: '8px',
                        textAlign: 'center'
                    }}>
                        <span style={{ 
                            color: data.hndlStatus === 'OPEN' ? '#ef4444' : '#00ff94', 
                            fontWeight: 600, 
                            fontSize: '0.8rem' 
                        }}>
                            HNDL: {data.hndlStatus === 'OPEN' ? '⛔ OPEN NOW' : '✅ MONITORED'} · CRQC: {data.crqcEstimate || '2031'}
                        </span>
                    </div>
                </div>

                {/* Quadrant 4: Critical Finding */}
                <div style={{
                    ...cardStyle,
                    background: 'rgba(220, 38, 38, 0.05)',
                    border: '1px solid rgba(220, 38, 38, 0.3)',
                }}>
                    <div style={cardHeader}>⛔ CRITICAL FINDING</div>
                    
                    <div style={{ marginBottom: '1rem' }}>
                        <h3 style={{ 
                            color: 'var(--text-primary)', 
                            fontSize: '1rem', 
                            fontWeight: 600,
                            marginBottom: '0.4rem'
                        }}>
                            {data.vendors?.[0]?.name || 'No critical vendor found'}
                        </h3>
                        {data.vendors?.[0] && (
                            <>
                                <div style={{ color: '#ef4444', fontFamily: 'var(--font-mono)', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                                    QMS: {data.vendors[0].qms} — {getTier(data.vendors[0].qms).toUpperCase()}
                                </div>
                                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                    Role: {data.vendors[0].role || 'Third-party Service'}
                                </div>
                            </>
                        )}
                    </div>

                    <div style={{ 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '0.35rem',
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)'
                    }}>
                        {data.vendors?.[0] && (
                            <>
                                <div>● Role: <strong>{data.vendors[0].role}</strong></div>
                                <div>● {data.vendors[0].endpoint_count || 0} endpoints scanned</div>
                            </>
                        )}
                        {data.threatAttributions?.[0] && (
                            <div>● Threat actor: <strong>{data.threatAttributions[0].actor}</strong></div>
                        )}
                        {data.deprecatedFeatures?.length > 0 && (
                            <div>● Deprecated: <strong>{data.deprecatedFeatures.slice(0, 2).join(', ')}</strong></div>
                        )}
                    </div>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════════
                 6-LAYER SCORING BREAKDOWN
                 ══════════════════════════════════════════════════════ */}
            {data.layersSummary && Object.keys(data.layersSummary).length > 0 && (
                <div style={{ ...cardStyle, marginBottom: '1.5rem' }}>
                    <div style={cardHeader}>6-LAYER SCORING BREAKDOWN <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— NIST IR 8547 / BIS / RBI</span></div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                        {Object.entries(LAYER_LABELS).map(([key, label]) => {
                            const val = data.layersSummary[key];
                            if (val === undefined) return null;
                            const score = typeof val === 'object' ? val.score ?? val.avg ?? 0 : val;
                            const pct = Math.min(100, Math.max(0, score));
                            const clr = pct >= 80 ? '#00ff94' : pct >= 60 ? '#f59e0b' : pct >= 40 ? '#f97316' : '#ef4444';
                            return (
                                <div key={key} style={{ 
                                    padding: '0.75rem', 
                                    background: 'var(--bg-main)', 
                                    borderRadius: '10px',
                                    textAlign: 'center',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.3rem', fontFamily: 'var(--font-mono)' }}>
                                        {label} ({LAYER_WEIGHTS[key]}%)
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: clr }}>
                                        {Math.round(score)}
                                    </div>
                                    <div style={{ 
                                        width: '100%', height: '4px', background: 'var(--bg-surface)', 
                                        borderRadius: '2px', overflow: 'hidden', marginTop: '0.3rem' 
                                    }}>
                                        <div style={{ width: `${pct}%`, height: '100%', background: clr, borderRadius: '2px' }}></div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════
                 VPN & API FINDINGS GRID
                 ══════════════════════════════════════════════════════ */}
            {((data.vpnFindings && data.vpnFindings.length > 0) || (data.apiFindings && data.apiFindings.length > 0)) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                    
                    {/* VPN Findings */}
                    <div style={cardStyle}>
                        <div style={cardHeader}>🔒 VPN FINDINGS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— IKE / SSL-VPN</span></div>
                        {data.vpnFindings && data.vpnFindings.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                {data.vpnFindings.map((vpn, i) => {
                                    const sc = vpn.score ?? 0;
                                    const clr = sc >= 80 ? '#00ff94' : sc >= 60 ? '#f59e0b' : sc >= 40 ? '#f97316' : '#ef4444';
                                    return (
                                        <div key={i} style={{
                                            padding: '0.6rem',
                                            background: 'var(--bg-main)',
                                            borderRadius: '8px',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                        }}>
                                            <div>
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                    {vpn.hostname}
                                                </div>
                                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                                    {vpn.type} {vpn.product ? `· ${vpn.product}` : ''}
                                                </div>
                                            </div>
                                            <div style={{ 
                                                fontSize: '1.1rem', fontWeight: 700, color: clr,
                                                fontFamily: 'var(--font-mono)',
                                            }}>
                                                {Math.round(sc)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>
                                No VPN endpoints discovered
                            </div>
                        )}
                    </div>

                    {/* API / JWT Findings */}
                    <div style={cardStyle}>
                        <div style={cardHeader}>🔑 API / JWT FINDINGS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— OAuth / mTLS</span></div>
                        {data.apiFindings && data.apiFindings.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                {data.apiFindings.map((api, i) => {
                                    const sc = api.score ?? 0;
                                    const clr = sc >= 80 ? '#00ff94' : sc >= 60 ? '#f59e0b' : sc >= 40 ? '#f97316' : '#ef4444';
                                    return (
                                        <div key={i} style={{
                                            padding: '0.6rem',
                                            background: 'var(--bg-main)',
                                            borderRadius: '8px',
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                    {api.hostname}
                                                </div>
                                                <div style={{ 
                                                    fontSize: '1.1rem', fontWeight: 700, color: clr,
                                                    fontFamily: 'var(--font-mono)',
                                                }}>
                                                    {Math.round(sc)}
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '0.2rem' }}>
                                                {api.jwt_algorithm ? `JWT: ${api.jwt_algorithm}` : ''}
                                                {api.oauth_signing_algs?.length > 0 ? ` · OAuth: ${api.oauth_signing_algs.join(', ')}` : ''}
                                                {api.aa_framework ? ' · 🇮🇳 AA Framework' : ''}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>
                                No API endpoints discovered
                            </div>
                        )}
                    </div>
                </div>
            )}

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
