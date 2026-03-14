import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { fetchTierConfig, getTierConfig, getTierFromQms, getTierDisplay, getTierColor, getStatusDisplay } from '../tierConfig';
import {
    ArrowLeft,
    Download,
    AlertTriangle,
    Search,
    ShieldAlert,
    CheckCircle2,
    Shield,
    Key,
    FileText,
    BarChart,
    Lock,
    Globe,
    Network,
    ShieldCheck,
    Award,
    ChevronDown,
    ChevronRight,
    Scan,
    Target,
    ClipboardCheck,
    Cpu,
    MessageSquare,
    Brain,
    Code,
    Skull,
    Flag,
} from 'lucide-react';
import { BarChart as ReBarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts';
import ThreatAssistant from '../components/ThreatAssistant';
import RemediationTimeline from '../components/RemediationTimeline';
import QuantumSimulation from '../components/QuantumSimulation';
import PQCConfigGenerator from '../components/PQCConfigGenerator';
import ComplianceDashboard from '../components/ComplianceDashboard';
import QuantumRiskPredictor from '../components/QuantumRiskPredictor';
import CBOMAttestation from '../components/CBOMAttestation';
import EmergingTechDashboard from '../components/EmergingTechDashboard';
import ContagionAnalysis from '../components/ContagionAnalysis';
import HNDLSimulator from '../components/HNDLSimulator';
import IndiaNQMTracker from '../components/IndiaNQMTracker';
import { API_BASE } from '../config';

function getTier(qms) { return getTierFromQms(qms); }

/* ── Shared card style with cyber hover ── */
const cardStyle = {
    padding: '1.5rem',
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-color)',
    borderRadius: '16px',
    transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
    position: 'relative',
    overflow: 'hidden',
};

const cardHeader = {
    color: 'var(--text-muted)',
    fontSize: '0.7rem',
    fontFamily: 'var(--font-mono)',
    marginBottom: '1rem',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
};

/* ── Phase divider for Scan → Analyze → Classify → Recommend → Certify flow ── */
function PhaseDivider({ icon, label, sublabel, id }) {
    return (
        <div id={id} style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            margin: '2.5rem 0 1.25rem', padding: '0 0.25rem',
            scrollMarginTop: '12rem',
        }}>
            <div style={{
                width: '32px', height: '32px', borderRadius: '8px',
                background: 'rgba(0,180,255,0.08)', border: '1px solid rgba(0,180,255,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
                {icon}
            </div>
            <div style={{ flex: 1 }}>
                <div style={{
                    fontSize: '0.7rem', fontFamily: 'var(--font-mono)', fontWeight: 700,
                    color: 'var(--accent-cyan)', letterSpacing: '0.08em', textTransform: 'uppercase',
                }}>{label}</div>
                {sublabel && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>{sublabel}</div>}
            </div>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, rgba(0,180,255,0.2), transparent)' }} />
        </div>
    );
}

/* ── Collapsible section wrapper ── */
function CollapsibleSection({ title, expanded, onToggle, count, children }) {
    return (
        <div style={{ ...cardStyle, marginBottom: '1.5rem' }}>
            <button onClick={onToggle} style={{
                width: '100%', background: 'none', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: 0, marginBottom: expanded ? '1rem' : 0,
            }}>
                <div style={cardHeader}>{title} {count !== undefined && <span style={{ opacity: 0.5 }}>({count})</span>}</div>
                {expanded
                    ? <ChevronDown size={16} color="var(--text-muted)" />
                    : <ChevronRight size={16} color="var(--text-muted)" />
                }
            </button>
            {expanded && children}
        </div>
    );
}

export default function Results() {
    const { scanId } = useParams();
    const [searchParams] = useSearchParams();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [remediationItems, setRemediationItems] = useState([]);
    const [expandedSections, setExpandedSections] = useState({});
    const [activeTab, setActiveTab] = useState('assessment');
    const [activeSubTab, setActiveSubTab] = useState({
        assessment: 'classify',
        remediation: 'recommend',
        intelligence: 'predict',
        governance: 'comply',
    });

    const switchSubTab = (tab, sub) => {
        setActiveSubTab(prev => ({ ...prev, [tab]: sub }));
    };

    const TAB_CONFIG = {
        assessment: {
            label: 'Assessment',
            icon: Target,
            subTabs: [
                { key: 'classify', label: 'Classify', icon: Target },
                { key: 'analyze', label: 'Analyze', icon: Scan },
            ],
        },
        remediation: {
            label: 'Remediation',
            icon: ClipboardCheck,
            subTabs: [
                { key: 'recommend', label: 'Recommend', icon: ClipboardCheck },
                { key: 'remediate', label: 'Remediate', icon: Code },
            ],
        },
        intelligence: {
            label: 'Intelligence',
            icon: Brain,
            subTabs: [
                { key: 'predict', label: 'Predict', icon: Brain },
                { key: 'simulate', label: 'Simulate', icon: Skull },
                { key: 'contagion', label: 'Contagion', icon: Network },
            ],
        },
        governance: {
            label: 'Governance',
            icon: ShieldCheck,
            subTabs: [
                { key: 'comply', label: 'Comply', icon: ClipboardCheck },
                { key: 'nqm', label: 'NQM', icon: Flag },
                { key: 'innovate', label: 'Innovate', icon: Cpu },
                { key: 'certify', label: 'Certify', icon: Award },
            ],
        },
    };

    const toggleSection = (key) => setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));

    const domain = searchParams.get('domain') || 'example.com';

    // Initialize remediation items from findings
    useEffect(() => {
        if (!data) return;
        const items = [];
        // Deprecated features -> remediation items
        (data.deprecatedFeatures || []).forEach((feat, i) => {
            items.push({ id: `dep-${i}`, title: feat, type: 'deprecated', status: 'todo', severity: 'high' });
        });
        // Critical vendors -> remediation items
        (data.vendors || []).filter(v => v.tier === 'critical' || v.tier === 'at-risk').forEach((v, i) => {
            items.push({ id: `vendor-${i}`, title: `Vendor risk: ${v.name} (QMS ${v.qms})`, type: 'vendor', status: 'todo', severity: v.tier === 'critical' ? 'critical' : 'high' });
        });
        // HNDL
        if (data.hndlStatus === 'OPEN') {
            items.push({ id: 'hndl-0', title: 'HNDL window open — begin PQC migration', type: 'hndl', status: 'todo', severity: 'critical' });
        }
        setRemediationItems(items);
    }, [data]);

    useEffect(() => {
        // Load tier config from backend and fetch results
        fetchTierConfig();
        const fetchResults = async () => {
            try {
                const response = await fetch(`${API_BASE}/api/results/${scanId}`);
                if (response.ok) {
                    const result = await response.json();
                    setData(result);
                    // Save to scan history for Dashboard
                    try {
                        const stored = JSON.parse(localStorage.getItem('cryptopulse_scans') || '[]');
                        if (!stored.find(s => s.scanId === scanId)) {
                            stored.push({
                                scanId,
                                domain: result.domain || domain,
                                bankQms: result.bankQms,
                                ecosystemQms: result.ecosystemQms,
                                tier: getTier(result.bankQms),
                                hasReport: true,
                                date: new Date().toISOString(),
                            });
                            localStorage.setItem('cryptopulse_scans', JSON.stringify(stored));
                        }
                    } catch { /* ignore storage errors */ }
                } else if (response.status === 404) {
                    setError('Scan results not found. The scan may still be in progress.');
                } else {
                    setError(`Failed to load results (status ${response.status})`);
                }
            } catch {
                setError('Could not connect to the backend server. Make sure it is running on port 8000.');
            } finally {
                setLoading(false);
            }
        };

        fetchResults();
    }, [scanId, domain]);

    if (loading || !data) {
        return (
            <div className="container cyber-hover pulse-hover" style={{ padding: '6rem 24px', textAlign: 'center', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '12px', transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
                <div style={{ color: 'var(--text-secondary)' }}>
                    {error ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.5rem' }}>
                            <AlertTriangle size={48} color="#ef4444" style={{ opacity: 0.8 }} />
                            <div style={{ color: '#ef4444', fontSize: '1.1rem', fontWeight: 500 }}>{error}</div>
                            <Link to="/enterprise" className="card-hover" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: 'rgba(0, 180, 255, 0.08)', border: '1px solid rgba(0, 180, 255, 0.2)', color: 'var(--accent-cyan)', textDecoration: 'none', borderRadius: '8px', fontWeight: 500, transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
                                onMouseEnter={e => {
                                  e.currentTarget.style.background = 'rgba(0, 180, 255, 0.15)';
                                  e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
                                  e.currentTarget.style.boxShadow = '0 8px 20px rgba(0, 180, 255, 0.2)';
                                  e.currentTarget.style.transform = 'translateY(-2px)';
                                }}
                                onMouseLeave={e => {
                                  e.currentTarget.style.background = 'rgba(0, 180, 255, 0.08)';
                                  e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.2)';
                                  e.currentTarget.style.boxShadow = 'none';
                                  e.currentTarget.style.transform = 'none';
                                }}
                            >
                                <ArrowLeft size={16} /> Run a new scan
                            </Link>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                            <Search size={48} className="animate-pulse" style={{ color: 'var(--accent-cyan)', opacity: 0.8 }} />
                            <h2 style={{ fontSize: '1.25rem', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>Compiling Enterprise Scan Results...</h2>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Retrieving deep cryptography intelligence.</p>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    const bankTier = getTier(data.bankQms);
    const ecosystemTier = getTier(data.ecosystemQms);
    const bankTierConfig = getTierDisplay(bankTier);
    const ecosystemTierConfig = getTierDisplay(ecosystemTier);
    const cfg = getTierConfig();

    return (
        <div className="container" style={{ padding: '2rem 24px 4rem' }}>

            {/* ═══════ STICKY HEADER ═══════ */}
            <div style={{
                position: 'sticky',
                top: 0,
                zIndex: 20,
                background: 'var(--bg-main)',
                paddingBottom: '0.5rem',
                marginLeft: '-24px',
                marginRight: '-24px',
                paddingLeft: '24px',
                paddingRight: '24px',
                borderBottom: '1px solid var(--border-color)',
            }}>
            
            {/* Header */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: '2rem',
                flexWrap: 'wrap',
                gap: '1.5rem',
                padding: '1.5rem',
                border: '2px solid rgba(0, 180, 255, 0.2)',
                borderRadius: '12px',
                
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Globe size={24} style={{ color: 'var(--accent-cyan)' }} />
                    </div>
                    <div>
                        <h1 style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            {data.domain}
                        </h1>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>Scanned {data.scanDate ? new Date(data.scanDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A'}</span>
                            <span style={{ opacity: 0.5 }}>|</span>
                            <span>ID: {data.scanId || scanId}</span>
                            <span style={{ opacity: 0.5 }}>|</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#00ff94', background: 'rgba(0,255,148,0.1)', padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem' }}>
                                <CheckCircle2 size={12} /> {data.source === 'real_scan' ? 'Live Scan' : String(data.source || 'real_scan').replace('_', ' ')}
                            </span>
                        </div>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                        onClick={async () => {
                            try {
                                const resp = await fetch(`${API_BASE}/api/scan/${scanId}/pqc-certificate`);
                                if (resp.ok) {
                                    const blob = await resp.blob();
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `PQC-Certificate-${data.domain || scanId}.pdf`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                }
                            } catch { /* backend unavailable */ }
                        }}
                        className="cyber-btn pulse-hover"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.625rem 1.25rem',
                            background: 'rgba(34,197,94,0.1)',
                            color: '#22c55e',
                            borderRadius: '8px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            border: '2px solid rgba(34,197,94,0.3)',
                            cursor: 'pointer',
                            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                        }}
                    >
                        <Award size={16} /> PQC Certificate
                    </button>
                    <Link
                        to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                        className="btn-primary cyber-btn pulse-hover"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.625rem 1.25rem',
                            background: 'var(--accent-cyan)',
                            color: '#000',
                            textDecoration: 'none',
                            borderRadius: '8px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            border: '2px solid var(--accent-cyan)',
                            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                        }}
                    >
                        <Download size={16} /> Download Report
                    </Link>
                </div>
            </div>

            {/* ═══════ MAIN TAB BAR ═══════ */}
            <div style={{
                display: 'flex', gap: '0', marginBottom: '0',
                borderBottom: '1px solid var(--border-color)',
                padding: '0 0.5rem',
            }}>
                {Object.entries(TAB_CONFIG).map(([key, cfg]) => {
                    const Icon = cfg.icon;
                    const isActive = activeTab === key;
                    return (
                        <button key={key} onClick={() => setActiveTab(key)} style={{
                            flex: 1, padding: '0.75rem 0.5rem',
                            background: 'none', border: 'none', cursor: 'pointer',
                            borderBottom: isActive ? '2px solid var(--accent-cyan)' : '2px solid transparent',
                            color: isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                            fontSize: '0.75rem', fontWeight: isActive ? 600 : 400,
                            fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
                            letterSpacing: '0.06em', transition: 'all 0.2s ease',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                        }}>
                            <Icon size={14} /> {cfg.label}
                        </button>
                    );
                })}
            </div>

            </div>{/* END STICKY HEADER */}

            {/* ═══════ SUB-TAB BAR ═══════ */}
            <div style={{
                display: 'flex', gap: '0.5rem', margin: '1.5rem 0',
                padding: '0.5rem', background: 'var(--bg-surface)',
                borderRadius: '10px', border: '1px solid var(--border-color)',
            }}>
                {TAB_CONFIG[activeTab].subTabs.map(sub => {
                    const SubIcon = sub.icon;
                    const isActive = activeSubTab[activeTab] === sub.key;
                    return (
                        <button key={sub.key}
                            onClick={() => switchSubTab(activeTab, sub.key)}
                            style={{
                                flex: 1, padding: '0.5rem', borderRadius: '8px',
                                background: isActive ? 'rgba(0,180,255,0.1)' : 'transparent',
                                border: isActive ? '1px solid rgba(0,180,255,0.3)' : '1px solid transparent',
                                color: isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                                cursor: 'pointer', fontSize: '0.72rem', fontWeight: isActive ? 600 : 400,
                                fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem',
                                transition: 'all 0.2s ease',
                            }}>
                            <SubIcon size={12} /> {sub.label}
                        </button>
                    );
                })}
            </div>

            {/* ═══════ EXECUTIVE VERDICT — single-glance assessment ═══════ */}
            {(() => {
                const critCount = (data.deprecatedFeatures?.length || 0) + (data.vendors?.filter(v => v.tier === 'critical')?.length || 0);
                const hndlOpen = data.hndlStatus === 'OPEN';
                const verdictColor = data.bankQms >= 80 ? '#22c55e' : data.bankQms >= 60 ? '#f59e0b' : '#ef4444';
                const verdictBg = data.bankQms >= 80 ? 'rgba(34,197,94,0.06)' : data.bankQms >= 60 ? 'rgba(245,158,11,0.06)' : 'rgba(239,68,68,0.06)';
                const verdictBorder = data.bankQms >= 80 ? 'rgba(34,197,94,0.25)' : data.bankQms >= 60 ? 'rgba(245,158,11,0.25)' : 'rgba(239,68,68,0.25)';
                const verdictText = data.bankQms >= 80
                    ? `${data.domain} demonstrates quantum-ready cryptographic posture.`
                    : data.bankQms >= 60
                    ? `${data.domain} requires targeted migration to achieve PQC readiness.`
                    : `${data.domain} has critical quantum vulnerabilities requiring immediate action.`;
                return (
                    <div className="animate-fade-in" style={{
                        padding: '1.25rem 1.5rem', marginBottom: '2rem', borderRadius: '12px',
                        background: verdictBg, border: `1px solid ${verdictBorder}`,
                        display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 300px' }}>
                            <div style={{
                                fontSize: '2.5rem', fontWeight: 800, fontFamily: 'var(--font-mono)',
                                color: verdictColor, lineHeight: 1, minWidth: '60px', textAlign: 'center',
                            }}>{data.bankQms}</div>
                            <div>
                                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                                    {verdictText}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                    {bankTierConfig.label} — Ecosystem {data.ecosystemQms}/100
                                    {data.ecosystemPenalty > 0 && <span style={{ color: '#ef4444' }}> (−{data.ecosystemPenalty} vendor penalty)</span>}
                                </div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                            {hndlOpen && (
                                <div style={{
                                    padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 700,
                                    background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontFamily: 'var(--font-mono)',
                                    display: 'flex', alignItems: 'center', gap: '0.3rem',
                                }}>
                                    <AlertTriangle size={12} /> HNDL OPEN
                                </div>
                            )}
                            {critCount > 0 && (
                                <div style={{
                                    padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 700,
                                    background: 'rgba(249,115,22,0.12)', color: '#f97316', fontFamily: 'var(--font-mono)',
                                }}>
                                    {critCount} CRITICAL
                                </div>
                            )}
                            {data.deprecatedFeatures?.length > 0 && (
                                <div style={{
                                    padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 700,
                                    background: 'rgba(245,158,11,0.12)', color: '#f59e0b', fontFamily: 'var(--font-mono)',
                                }}>
                                    {data.deprecatedFeatures.length} DEPRECATED
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* ═══════ TAB: ASSESSMENT > CLASSIFY ═══════ */}
            {activeTab === 'assessment' && activeSubTab.assessment === 'classify' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-classify" icon={<Target size={16} color="var(--accent-cyan)" />} label="Classify" sublabel="Cryptographic risk classification and posture scoring" />

            {/* Main 4-Quadrant Grid */}
            <div className="animate-fade-in"
                style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '1.5rem',
                marginBottom: '2rem'
            }}>
                
{/* Quadrant 1: Bank QMS + Migration Band */}
                <div 
                    className="card-hover animate-slide-up"
                    style={cardStyle}
                >
                    <div style={cardHeader}>BANK QMS</div>
                    <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                        <div className="animate-scale-in"
                            style={{ 
                                fontSize: '3.5rem', 
                                fontWeight: 700, 
                                color: bankTierConfig.color,
                                lineHeight: 1
                            }}
                        >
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
                            <div className="animate-progress-bar"
                                style={{ 
                                    width: `${data.bankQms}%`, 
                                    height: '100%', 
                                    background: bankTierConfig.color,
                                    borderRadius: '4px'
                                }}
                            />
                        </div>
                        <div style={{ 
                            color: bankTierConfig.color,
                            fontWeight: 600,
                            fontSize: '0.95rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.4rem'
                        }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: bankTierConfig.color }}></div> 
                            {bankTierConfig.label}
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
                            marginTop: '0.75rem',
                            textAlign: 'center',
                            fontSize: '0.7rem',
                            fontFamily: 'var(--font-mono)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.5rem',
                            color: data.confidence.level === 'HIGH' ? '#00ff94' : data.confidence.level === 'MEDIUM' ? '#f59e0b' : '#ef4444',
                        }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', background: 'var(--bg-main)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                                {data.confidence.level === 'HIGH' ? <CheckCircle2 size={12}/> : <AlertTriangle size={12}/>} 
                                {data.confidence.level} CONFIDENCE
                            </span>
                            <span style={{ color: 'var(--text-muted)' }}>{data.confidence.endpoint_count} endpoints</span>
                            <span style={{ color: 'var(--text-muted)' }}>{data.confidence.data_source_count} sources</span>
                        </div>
                    )}
                    <p style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.8rem', 
                        textAlign: 'center',
                        lineHeight: 1.5,
                        marginTop: '0.75rem',
                    }}>
                        {data.endpoints?.total || 0} endpoints scanned • {data.endpoints?.successful || 0} successful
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
                        animation: 'pulse 2s infinite',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        background: 'rgba(239, 68, 68, 0.1)',
                        padding: '4px 8px',
                        borderRadius: '12px'
                    }}>
                        <AlertTriangle size={12} /> ACTION REQUIRED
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
                            fontSize: '0.95rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.4rem'
                        }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: ecosystemTierConfig.color }}></div>
                            {ecosystemTierConfig.label}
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
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            gap: '0.5rem'
                        }}>
                            <Network size={14} /> Penalty: −{data.ecosystemPenalty} pts from {data.vendorCount} vendors
                        </div>
                    )}
                    <div style={{ 
                        color: 'var(--text-secondary)', 
                        fontSize: '0.85rem', 
                        textAlign: 'center',
                        lineHeight: 1.5,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.25rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <AlertTriangle size={16} color="#ef4444" />
                            <strong>{Math.abs(data.bankQms - data.ecosystemQms)} points weaker</strong> than your own infrastructure.
                        </div>
                        <div style={{ opacity: 0.8 }}>The risk originates in your vendor chain.</div>
                    </div>
                </div>

                {/* Quadrant 3: Confidentiality Horizon — Mosca per data class */}
                <div style={cardStyle}>
                    <div style={cardHeader}>CONFIDENTIALITY HORIZON <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— MOSCA'S THEOREM</span></div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {Object.entries(cfg.dataClasses || {
                            loanSignatures: { label: 'Loan Signatures', shelf_life_years: 20 },
                            kycDocuments: { label: 'KYC Documents', shelf_life_years: 7 },
                            transactionRecords: { label: 'Transaction Records', shelf_life_years: 7 },
                            upiTransactions: { label: 'UPI Transactions', shelf_life_years: 7 },
                            auditLogs: { label: 'Audit Logs', shelf_life_years: 7 },
                            sessionKeys: { label: 'Session Keys', shelf_life_years: 0 },
                        }).map(([key, dcInfo]) => {
                            const horizon = data.confidentialityHorizon?.[key] || data.moscaPerDataClass?.[key];
                            const status = (typeof horizon === 'object' ? horizon?.status : horizon) || 'UNKNOWN';
                            const sc = getStatusDisplay(status);
const displayYear = (typeof horizon === 'object'
                                ? (horizon?.action_deadline ?? horizon?.year ?? '—')
                                : (horizon || '—'));
                            
                            return (
                                <div 
                                    key={key}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '0.5rem 0.75rem',
                                        background: `${sc.color}18`,
                                        borderRadius: '6px',
                                    }}
                                >
                                    <span style={{ 
                                        color: 'var(--text-primary)', 
                                        fontSize: '0.85rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        fontWeight: 500
                                    }}>
                                        {status === 'SAFE' ? <CheckCircle2 size={16} color={sc.color} /> : status === 'WARNING' ? <AlertTriangle size={16} color={sc.color} /> : <ShieldAlert size={16} color={sc.color} />}
                                        {dcInfo.label}
                                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 400 }}>({dcInfo.shelf_life_years}yr)</span>
                                    </span>
                                    <span style={{ 
                                        color: sc.color,
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.85rem',
                                        fontWeight: 600
                                    }}>
                                        {status === 'SAFE' ? 'SAFE' : displayYear}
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
                        textAlign: 'center',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem'
                    }}>
                        {data.hndlStatus === 'OPEN' ? <AlertTriangle size={16} color="#ef4444" /> : <CheckCircle2 size={16} color="#00ff94" />}
                        <span style={{ 
                            color: data.hndlStatus === 'OPEN' ? '#ef4444' : '#00ff94', 
                            fontWeight: 600, 
                            fontSize: '0.85rem' 
                        }}>
                            HNDL: {data.hndlStatus === 'OPEN' ? 'WINDOW OPEN' : 'MONITORED'} <span style={{opacity: 0.5, margin: '0 4px'}}>|</span> CRQC: {data.crqcEstimate || '2031'}
                        </span>
                    </div>
                </div>

                {/* Quadrant 4: Critical Finding */}
                <div style={{
                    ...cardStyle,
                    background: 'rgba(220, 38, 38, 0.05)',
                    border: '1px solid rgba(220, 38, 38, 0.3)',
                }}>
                    <div style={{...cardHeader, display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ef4444'}}>
                        <AlertTriangle size={14} /> CRITICAL FINDING
                    </div>
                    
                    <div style={{ marginBottom: '1rem' }}>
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
                                <div style={{ color: '#ef4444', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#ef4444' }}></div>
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
                        gap: '0.5rem',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)',
                        background: 'var(--bg-main)',
                        padding: '1rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)'
                    }}>
                        {data.vendors?.[0] && (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '0.5rem' }}>
                                    <span style={{color: 'var(--text-muted)'}}>Role:</span> 
                                    <strong style={{color: 'var(--text-primary)'}}>{data.vendors[0].role}</strong>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '0.5rem' }}>
                                    <span style={{color: 'var(--text-muted)'}}>Endpoints:</span> 
                                    <strong style={{color: 'var(--text-primary)'}}>{data.vendors[0].endpoint_count || 0} scanned</strong>
                                </div>
                            </>
                        )}
                        {data.threatAttributions?.[0] && (
                            <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '0.5rem' }}>
                                <span style={{color: 'var(--text-muted)'}}>Threat actor:</span>
                                <strong style={{color: 'var(--text-primary)'}}>{data.threatAttributions[0].actor}</strong>
                            </div>
                        )}
                        {data.deprecatedFeatures?.length > 0 && (
                            <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '0.5rem' }}>
                                <span style={{color: 'var(--text-muted)'}}>Deprecated:</span>
                                <strong style={{color: 'var(--text-primary)'}}>{data.deprecatedFeatures.slice(0, 2).join(', ')}</strong>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            </div>
            )}

            {/* ═══════ TAB: ASSESSMENT > ANALYZE ═══════ */}
            {activeTab === 'assessment' && activeSubTab.assessment === 'analyze' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-analyze" icon={<Scan size={16} color="var(--accent-cyan)" />} label="Analyze" sublabel="Cipher suite validation, crypto inventory, and endpoint assessment" />

            {/* Quantum Threat Intelligence Engine — moved up for analysis-first flow */}
            <div style={{ ...cardStyle, marginBottom: '1.5rem' }}>
                <QuantumSimulation scanId={scanId} />
            </div>

            {/* Charts Section - Topic Specific (collapsible) */}
            {(data.layersSummary || data.vpnFindings || data.apiFindings) && (
                <CollapsibleSection
                    title="SECURITY ANALYSIS CHARTS"
                    expanded={expandedSections.charts !== false}
                    onToggle={() => toggleSection('charts')}
                >
                    
                    {/* Layer Scores Bar Chart */}
                    {data.layersSummary && Object.keys(data.layersSummary).length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                            <h4 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>6-Layer Security Scores</h4>
                            <ResponsiveContainer width="100%" height={200}>
                                <ReBarChart data={Object.entries(data.layersSummary).map(([key, val]) => {
                                    const layerInfo = cfg.layers?.[key];
                                    const label = layerInfo?.label || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                                    const score = typeof val === 'object' ? val.average_score ?? val.score ?? val.avg ?? 0 : val;
                                    return { name: label, score: Math.round(score), fullMark: 100 };
                                })}>
                                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} interval={0} />
                                    <YAxis stroke="var(--text-muted)" fontSize={11} domain={[0, 100]} />
                                    <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px' }} />
                                    <Bar dataKey="score" fill="#0d9488" radius={[4, 4, 0, 0]}>
                                        {Object.entries(data.layersSummary).map(([, val], index) => {
                                            const score = typeof val === 'object' ? val.average_score ?? val.score ?? val.avg ?? 0 : val;
                                            return <Cell key={`cell-${index}`} fill={getTierColor(score)} />;
                                        })}
                                    </Bar>
                                </ReBarChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* VPN/API Scores Comparison */}
                    {(data.vpnFindings?.length > 0 || data.apiFindings?.length > 0) && (
                        <div>
                            <h4 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>Endpoint Security Scores</h4>
                            <ResponsiveContainer width="100%" height={180}>
                                <ReBarChart data={[
                                    ...(data.vpnFindings || []).map(v => ({ name: v.hostname?.substring(0, 15) || 'VPN', score: v.score ?? 0, type: 'VPN' })),
                                    ...(data.apiFindings || []).map(a => ({ name: a.hostname?.substring(0, 15) || 'API', score: a.score ?? 0, type: 'API' }))
                                ].slice(0, 8)}>
                                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} interval={0} />
                                    <YAxis stroke="var(--text-muted)" fontSize={11} domain={[0, 100]} />
                                    <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px' }} />
                                    <Bar dataKey="score" fill="#0d9488" radius={[4, 4, 0, 0]}>
                                        {[
                                            ...(data.vpnFindings || []).map(v => v.score ?? 0),
                                            ...(data.apiFindings || []).map(a => a.score ?? 0)
                                        ].slice(0, 8).map((score, index) => (
                                            <Cell key={`cell-${index}`} fill={getTierColor(score)} />
                                        ))}
                                    </Bar>
                                </ReBarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </CollapsibleSection>
            )}

            {/* ══════════════════════════════════════════════════════
                 6-LAYER SCORING BREAKDOWN (collapsible)
                 ══════════════════════════════════════════════════════ */}
            {data.layersSummary && Object.keys(data.layersSummary).length > 0 && (
                <CollapsibleSection
                    title={<>6-LAYER SCORING BREAKDOWN <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— NIST IR 8547 / BIS / RBI</span></>}
                    expanded={expandedSections.layers !== false}
                    onToggle={() => toggleSection('layers')}
                    count={Object.keys(data.layersSummary).length}
                >
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                        {Object.entries(data.layersSummary).map(([key, val]) => {
                            const layerInfo = cfg.layers?.[key];
                            const label = layerInfo?.label || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                            const weightPct = layerInfo?.weight_pct ?? (typeof val === 'object' ? val.weight ?? '—' : '—');
                            const score = typeof val === 'object' ? val.average_score ?? val.score ?? val.avg ?? 0 : val;
                            const pct = Math.min(100, Math.max(0, score));
                            const clr = getTierColor(pct);
                            return (
                                <div key={key} style={{ 
                                    padding: '0.75rem', 
                                    background: 'var(--bg-main)', 
                                    borderRadius: '10px',
                                    textAlign: 'center',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.3rem', fontFamily: 'var(--font-mono)' }}>
                                        {label} ({weightPct}%)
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
                </CollapsibleSection>
            )}

            {/* ══════════════════════════════════════════════════════
                 VPN & API FINDINGS GRID (collapsible, starts collapsed)
                 ══════════════════════════════════════════════════════ */}
            {((data.vpnFindings && data.vpnFindings.length > 0) || (data.apiFindings && data.apiFindings.length > 0)) && (
                <CollapsibleSection
                    title={<>ENDPOINT FINDINGS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— VPN / API / JWT</span></>}
                    expanded={!!expandedSections.endpoints}
                    onToggle={() => toggleSection('endpoints')}
                    count={(data.vpnFindings?.length || 0) + (data.apiFindings?.length || 0)}
                >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem' }}>

                    {/* VPN Findings */}
                    <div style={cardStyle}>
                        <div style={{...cardHeader, display: 'flex', alignItems: 'center', gap: '0.4rem'}}>
                            <Shield size={14} style={{ color: 'var(--accent-cyan)' }} /> VPN FINDINGS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— IKE / SSL-VPN</span>
                        </div>
                        {data.vpnFindings && data.vpnFindings.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                {data.vpnFindings.map((vpn, i) => {
                                    const sc = vpn.score ?? 0;
                                    const clr = getTierColor(sc);
                                    return (
                                        <div key={i} style={{
                                            padding: '0.75rem',
                                            background: 'var(--bg-main)',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-color)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                        }}>
                                            <div>
                                                <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                    {vpn.hostname}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                                    {vpn.type} {vpn.product ? `· ${vpn.product}` : ''}
                                                </div>
                                            </div>
                                            <div style={{ 
                                                fontSize: '1.1rem', fontWeight: 700, color: clr,
                                                fontFamily: 'var(--font-mono)',
                                                background: `${clr}15`,
                                                padding: '4px 8px',
                                                borderRadius: '6px'
                                            }}>
                                                {Math.round(sc)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '1.5rem', background: 'var(--bg-main)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                                No VPN endpoints discovered
                            </div>
                        )}
                    </div>

                    {/* API / JWT Findings */}
                    <div style={cardStyle}>
                        <div style={{...cardHeader, display: 'flex', alignItems: 'center', gap: '0.4rem'}}>
                            <Key size={14} style={{ color: 'var(--accent-cyan)' }} /> API / JWT FINDINGS <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>— OAuth / mTLS</span>
                        </div>
                        {data.apiFindings && data.apiFindings.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                {data.apiFindings.map((api, i) => {
                                    const sc = api.score ?? 0;
                                    const clr = getTierColor(sc);
                                    return (
                                        <div key={i} style={{
                                            padding: '0.75rem',
                                            background: 'var(--bg-main)',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-color)',
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                                                    {api.hostname}
                                                </div>
                                                <div style={{ 
                                                    fontSize: '1.1rem', fontWeight: 700, color: clr,
                                                    fontFamily: 'var(--font-mono)',
                                                    background: `${clr}15`,
                                                    padding: '4px 8px',
                                                    borderRadius: '6px'
                                                }}>
                                                    {Math.round(sc)}
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '0.4rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.4rem' }}>
                                                {api.jwt_algorithm ? `JWT: ${api.jwt_algorithm}` : ''}
                                                {api.oauth_signing_algs?.length > 0 ? ` · OAuth: ${api.oauth_signing_algs.join(', ')}` : ''}
                                                {api.aa_framework ? ' · India AA Framework' : ''}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '1.5rem', background: 'var(--bg-main)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                                No API endpoints discovered
                            </div>
                        )}
                    </div>
                </div>
                </CollapsibleSection>
            )}



            {/* ═══════ Threat Actor Attribution ═══════ */}
            {data.threatAttributions?.length > 0 && (
                <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                    <div style={cardHeader}>THREAT ACTOR ATTRIBUTION</div>
                    <div style={{ display: 'grid', gap: '0.75rem' }}>
                        {data.threatAttributions.map((t, i) => (
                            <div key={i} style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.06)', borderRadius: '10px', border: '1px solid rgba(239, 68, 68, 0.15)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                    <span style={{ fontWeight: 600, color: '#ef4444', fontSize: '0.95rem' }}>{t.actor}</span>
                                    <span style={{ padding: '2px 8px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 600,
                                        background: t.relevance === 'HIGH' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(249, 115, 22, 0.15)',
                                        color: t.relevance === 'HIGH' ? '#ef4444' : '#f97316' }}>{t.relevance}</span>
                                </div>
                                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.25rem' }}>{t.description}</div>
                                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    <span>Origin: {t.origin}</span>
                                    {t.vendor && <span>Via: {t.vendor}</span>}
                                    <span>Ref: {t.reference}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ═══════ Confidence Scoring ═══════ */}
            {data.confidence && (
                <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                    <div style={cardHeader}>SCAN CONFIDENCE</div>
                    <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: data.confidence.level === 'HIGH' ? '#00ff94' : data.confidence.level === 'MEDIUM' ? '#f59e0b' : '#ef4444' }}>
                                {data.confidence.level}
                            </div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Confidence Level</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>{data.confidence.display || `±${data.confidence.uncertainty}`}</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Score Margin</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{data.confidence.endpoint_count || data.endpoints?.total || 0}</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Endpoints Sampled</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>{data.confidence.data_source_count || '-'}</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Data Sources</div>
                        </div>
                    </div>
                </div>
            )}
            </div>
            )}

            {/* ═══════ TAB: REMEDIATION > RECOMMEND ═══════ */}
            {activeTab === 'remediation' && activeSubTab.remediation === 'recommend' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-recommend" icon={<ClipboardCheck size={16} color="var(--accent-cyan)" />} label="Recommend" sublabel="PQC migration roadmap and actionable remediation steps" />

            {/* ═══════ PQC Migration Roadmap (Timeline) ═══════ */}
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <RemediationTimeline scanData={data} />
            </div>

            {/* ═══════ PQC Configuration Generator ═══════ */}
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <PQCConfigGenerator scanData={data} />
            </div>

            {/* ═══════ Remediation Tracker (Kanban) ═══════ */}
            {remediationItems.length > 0 && (
                <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                    <div style={cardHeader}>REMEDIATION TRACKER</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', minHeight: '120px' }}>
                        {['todo', 'in_progress', 'resolved'].map(col => (
                            <div key={col}>
                                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: col === 'todo' ? '#ef4444' : col === 'in_progress' ? '#f59e0b' : '#00ff94', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    {col === 'todo' ? 'To Address' : col === 'in_progress' ? 'In Progress' : 'Resolved'} ({remediationItems.filter(it => it.status === col).length})
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {remediationItems.filter(it => it.status === col).map(item => (
                                        <div key={item.id} style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-secondary)' }}
                                            onClick={() => {
                                                const next = item.status === 'todo' ? 'in_progress' : item.status === 'in_progress' ? 'resolved' : 'todo';
                                                setRemediationItems(prev => prev.map(p => p.id === item.id ? { ...p, status: next } : p));
                                            }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                                <span style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '0.8rem' }}>{item.title.length > 60 ? item.title.slice(0, 57) + '...' : item.title}</span>
                                                <span style={{ padding: '1px 6px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 600,
                                                    background: item.severity === 'critical' ? 'rgba(220, 38, 38, 0.15)' : 'rgba(239, 68, 68, 0.1)',
                                                    color: item.severity === 'critical' ? '#dc2626' : '#ef4444' }}>{item.severity}</span>
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Click to move →</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Action Buttons (moved from Analyze) */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'center', 
                gap: '1rem',
                flexWrap: 'wrap',
                marginBottom: '2rem',
                marginTop: '1.5rem'
            }}>
                <Link 
                    to={`/ecosystem/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500,
                        transition: 'all 0.2s',
                    }}
                    onMouseOver={e => e.currentTarget.style.background = 'var(--bg-main)'}
                    onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                >
                    <Network size={16} /> Ecosystem Graph
                </Link>
                <Link 
                    to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500,
                        transition: 'all 0.2s',
                    }}
                    onMouseOver={e => e.currentTarget.style.background = 'var(--bg-main)'}
                    onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                >
                    <FileText size={16} /> Migration Roadmap
                </Link>
                <Link 
                    to={`/reports/${scanId}?domain=${encodeURIComponent(domain)}`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.875rem 1.5rem',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500,
                        transition: 'all 0.2s',
                    }}
                    onMouseOver={e => e.currentTarget.style.background = 'var(--bg-main)'}
                    onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                >
                    <ShieldCheck size={16} /> Full CBOM
                </Link>
                <Link 
                    to={`/presentation/${scanId}`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.875rem 1.5rem',
                        background: 'rgba(0, 180, 255, 0.1)',
                        border: '1px solid rgba(0, 180, 255, 0.3)',
                        borderRadius: '8px',
                        color: 'var(--accent-cyan)',
                        textDecoration: 'none',
                        fontSize: '0.9rem',
                        fontWeight: 500,
                        transition: 'all 0.2s',
                    }}
                    onMouseOver={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.15)'}
                    onMouseOut={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.1)'}
                >
                    <BarChart size={16} /> Board Presentation
                </Link>
            </div>

            </div>
            )}

            {/* ═══════ TAB: REMEDIATION > REMEDIATE ═══════ */}
            {activeTab === 'remediation' && activeSubTab.remediation === 'remediate' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-remediate" icon={<Code size={16} color="var(--accent-cyan)" />} label="Remediate" sublabel="Ready-to-deploy PQC server configurations" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <PQCConfigGenerator scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: INTELLIGENCE > PREDICT ═══════ */}
            {activeTab === 'intelligence' && activeSubTab.intelligence === 'predict' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-predict" icon={<Brain size={16} color="var(--accent-cyan)" />} label="Predict" sublabel="AI-powered quantum risk timeline and what-if scenario modeling" />

            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <QuantumRiskPredictor scanData={data} />
            </div>

            </div>
            )}

            {/* ═══════ TAB: INTELLIGENCE > SIMULATE ═══════ */}
            {activeTab === 'intelligence' && activeSubTab.intelligence === 'simulate' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-simulate" icon={<Skull size={16} color="#ef4444" />} label="Simulate" sublabel="Harvest Now, Decrypt Later attack simulation and Mosca's Inequality analysis" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <HNDLSimulator scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: INTELLIGENCE > CONTAGION ═══════ */}
            {activeTab === 'intelligence' && activeSubTab.intelligence === 'contagion' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-contagion" icon={<Network size={16} color="#f59e0b" />} label="Contagion" sublabel="Cross-bank quantum contagion analysis and systemic risk assessment" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <ContagionAnalysis scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: GOVERNANCE > COMPLY ═══════ */}
            {activeTab === 'governance' && activeSubTab.governance === 'comply' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-comply" icon={<ClipboardCheck size={16} color="var(--accent-cyan)" />} label="Comply" sublabel="Regulatory compliance mapping — RBI, NIST, CERT-In, India NQM, PCI DSS" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <ComplianceDashboard scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: GOVERNANCE > NQM ═══════ */}
            {activeTab === 'governance' && activeSubTab.governance === 'nqm' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-nqm" icon={<Flag size={16} color="#f59e0b" />} label="NQM Compliance" sublabel="India National Quantum Mission roadmap tracking and CII compliance" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <IndiaNQMTracker scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: GOVERNANCE > INNOVATE ═══════ */}
            {activeTab === 'governance' && activeSubTab.governance === 'innovate' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-innovate" icon={<Cpu size={16} color="var(--accent-cyan)" />} label="Innovate" sublabel="Emerging technology readiness — QKD, crypto agility, zero-trust alignment" />
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <EmergingTechDashboard scanData={data} />
            </div>
            </div>
            )}

            {/* ═══════ TAB: GOVERNANCE > CERTIFY ═══════ */}
            {activeTab === 'governance' && activeSubTab.governance === 'certify' && (
            <div style={{ animation: 'tabFadeIn 0.3s ease-out' }}>
            <PhaseDivider id="phase-certify" icon={<Award size={16} color="var(--accent-cyan)" />} label="Certify & Export" sublabel="PQC certification, reporting, and integration actions" />

            {/* CBOM Attestation */}
            <div style={{ ...cardStyle, marginBottom: '2rem' }}>
                <CBOMAttestation scanId={scanId} scanData={data} />
            </div>

            {/* Integration Actions */}
            <IntegrationActions scanId={scanId} domain={domain} data={data} />

            {/* Locked Features Teaser */}
            <div style={{
                padding: '2rem',
                background: 'var(--bg-surface)',
                border: '1px dashed var(--border-color)',
                borderRadius: '16px',
                opacity: 0.8
            }}>
                <div style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    marginBottom: '1.5rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem'
                }}>
                    <Lock size={14} /> Enterprise Edition Features
                </div>
                <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '2.5rem',
                    flexWrap: 'wrap'
                }}>
                    {['Continuous Monitoring', 'SIEM Integration', 'Drift History'].map(feature => (
                        <span
                            key={feature}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                color: 'var(--text-muted)',
                                fontSize: '0.95rem',
                                opacity: 0.7,
                                filter: 'blur(0.5px)'
                            }}
                        >
                            <span style={{width: 6, height: 6, borderRadius: '50%', backgroundColor: 'var(--text-muted)'}}></span> {feature}
                        </span>
                    ))}
                </div>
                <div style={{ textAlign: 'center', marginTop: '2rem' }}>
                    <Link
                        to="/pricing"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.75rem 1.5rem',
                            color: 'var(--accent-cyan)',
                            textDecoration: 'none',
                            fontSize: '0.95rem',
                            fontWeight: 500,
                            border: '1px solid rgba(0, 180, 255, 0.3)',
                            borderRadius: '8px'
                        }}
                    >
                        Upgrade to Professional <ArrowLeft size={16} style={{ transform: 'rotate(180deg)' }} />
                    </Link>
                </div>
            </div>
            </div>
            )}

            {/* ═══════ Quantum Threat Intelligence Assistant ═══════ */}
            <ThreatAssistant scanId={scanId} scanData={data} />
        </div>
    );
}


/* ── Jira / Slack / Teams / SIEM / Email / Export Integration Panel ── */
function IntegrationActions({ scanId, domain, data }) {
    const [jiraStatus, setJiraStatus] = useState(null);
    const [slackStatus, setSlackStatus] = useState(null);
    const [teamsStatus, setTeamsStatus] = useState(null);
    const [siemStatus, setSiemStatus] = useState(null);
    const [emailStatus, setEmailStatus] = useState(null);
    const [jiraLoading, setJiraLoading] = useState(false);
    const [slackLoading, setSlackLoading] = useState(false);
    const [teamsLoading, setTeamsLoading] = useState(false);
    const [siemLoading, setSiemLoading] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);

    const handleJiraExport = async () => {
        setJiraLoading(true);
        setJiraStatus(null);
        try {
            // Try to load saved Jira settings
            const settingsResp = await fetch(`${API_BASE}/api/settings/integrations`);
            let jiraUrl = '', projectKey = 'SEC', apiToken = '';
            if (settingsResp.ok) {
                const s = await settingsResp.json();
                jiraUrl = s.settings?.jira_url || '';
                projectKey = s.settings?.jira_project_key || 'SEC';
                apiToken = s.settings?.jira_api_token || '';
            }

            const resp = await fetch(`${API_BASE}/api/integrations/jira`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    scan_id: scanId,
                    jira_url: jiraUrl,
                    project_key: projectKey,
                    api_token: apiToken || null,
                }),
            });
            const result = await resp.json();
            if (result.status === 'created') {
                setJiraStatus({ ok: true, msg: `${result.created_tickets.length} tickets created in Jira` });
            } else if (result.status === 'preview') {
                setJiraStatus({ ok: true, msg: `${result.tickets.length} tickets prepared. Configure Jira in Settings to auto-create.` });
            } else {
                setJiraStatus({ ok: false, msg: result.message || 'Failed' });
            }
        } catch {
            setJiraStatus({ ok: false, msg: 'Could not connect to backend' });
        } finally {
            setJiraLoading(false);
        }
    };

    const handleSlackNotify = async () => {
        setSlackLoading(true);
        setSlackStatus(null);
        try {
            const settingsResp = await fetch(`${API_BASE}/api/settings/integrations`);
            let webhookUrl = '';
            if (settingsResp.ok) {
                const s = await settingsResp.json();
                webhookUrl = s.settings?.slack_webhook_url || '';
            }

            const resp = await fetch(`${API_BASE}/api/integrations/slack`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    scan_id: scanId,
                    webhook_url: webhookUrl || 'https://hooks.slack.com/preview',
                }),
            });
            const result = await resp.json();
            if (result.status === 'sent') {
                setSlackStatus({ ok: true, msg: 'Notification sent to Slack' });
            } else if (result.status === 'preview') {
                setSlackStatus({ ok: true, msg: 'Slack message prepared. Configure webhook in Settings to send.' });
            } else {
                setSlackStatus({ ok: false, msg: result.message || 'Failed' });
            }
        } catch {
            setSlackStatus({ ok: false, msg: 'Could not connect to backend' });
        } finally {
            setSlackLoading(false);
        }
    };

    const handleTeamsNotify = async () => {
        setTeamsLoading(true);
        setTeamsStatus(null);
        try {
            const settingsResp = await fetch(`${API_BASE}/api/settings/integrations`);
            let webhookUrl = '';
            if (settingsResp.ok) {
                const s = await settingsResp.json();
                webhookUrl = s.settings?.teams_webhook_url || '';
            }
            const resp = await fetch(`${API_BASE}/api/integrations/teams`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scan_id: scanId, webhook_url: webhookUrl || '' }),
            });
            const result = await resp.json();
            if (result.status === 'sent') {
                setTeamsStatus({ ok: true, msg: 'Notification sent to Teams' });
            } else if (result.status === 'preview') {
                setTeamsStatus({ ok: true, msg: 'Teams card prepared. Configure webhook in Settings to send.' });
            } else {
                setTeamsStatus({ ok: false, msg: result.message || 'Failed' });
            }
        } catch {
            setTeamsStatus({ ok: false, msg: 'Could not connect to backend' });
        } finally {
            setTeamsLoading(false);
        }
    };

    const handleSIEMExport = async () => {
        setSiemLoading(true);
        setSiemStatus(null);
        try {
            const resp = await fetch(`${API_BASE}/api/integrations/siem`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scan_id: scanId }),
            });
            const result = await resp.json();
            if (result.status === 'sent') {
                setSiemStatus({ ok: true, msg: `${result.events_sent}/${result.events_total} events sent to ${result.siem_type}` });
            } else if (result.status === 'preview') {
                setSiemStatus({ ok: true, msg: `${result.events?.length} events prepared. Configure SIEM in Settings.` });
            } else {
                setSiemStatus({ ok: false, msg: result.message || 'Failed' });
            }
        } catch {
            setSiemStatus({ ok: false, msg: 'Could not connect to backend' });
        } finally {
            setSiemLoading(false);
        }
    };

    const handleEmailAlert = async () => {
        setEmailLoading(true);
        setEmailStatus(null);
        try {
            const resp = await fetch(`${API_BASE}/api/integrations/email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scan_id: scanId }),
            });
            const result = await resp.json();
            if (result.status === 'sent') {
                setEmailStatus({ ok: true, msg: `${result.emails_sent} emails sent` });
            } else if (result.status === 'preview') {
                setEmailStatus({ ok: true, msg: result.message + '. Set SMTP env vars to send.' });
            } else {
                setEmailStatus({ ok: false, msg: result.message || 'Failed' });
            }
        } catch {
            setEmailStatus({ ok: false, msg: 'Could not connect to backend' });
        } finally {
            setEmailLoading(false);
        }
    };

    const handleExportJSON = () => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cryptopulse-${domain}-${scanId}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const actionBtnStyle = {
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
        padding: '1.25rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
        borderRadius: '12px', cursor: 'pointer', transition: 'all 0.15s', color: 'var(--text-primary)',
        fontSize: '0.85rem', fontWeight: 500, minWidth: '140px',
    };

    return (
        <div style={{ marginBottom: '2rem' }}>
            <div style={{
                color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase',
                letterSpacing: '0.05em', marginBottom: '1rem', textAlign: 'center'
            }}>
                Integrations
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button onClick={handleJiraExport} disabled={jiraLoading} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = '#2684FF'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <ClipboardCheck size={20} color="#2684FF" />
                    {jiraLoading ? 'Creating...' : 'Jira Tickets'}
                </button>
                <button onClick={handleSlackNotify} disabled={slackLoading} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = '#4A154B'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <MessageSquare size={20} color="#4A154B" />
                    {slackLoading ? 'Sending...' : 'Slack'}
                </button>
                <button onClick={handleTeamsNotify} disabled={teamsLoading} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = '#6264A7'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <Network size={20} color="#6264A7" />
                    {teamsLoading ? 'Sending...' : 'Teams'}
                </button>
                <button onClick={handleSIEMExport} disabled={siemLoading} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = '#ff6b35'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <Cpu size={20} color="#ff6b35" />
                    {siemLoading ? 'Streaming...' : 'SIEM Export'}
                </button>
                <button onClick={handleEmailAlert} disabled={emailLoading} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = '#00b894'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <FileText size={20} color="#00b894" />
                    {emailLoading ? 'Sending...' : 'Email Alert'}
                </button>
                <button onClick={handleExportJSON} style={actionBtnStyle}
                    onMouseOver={e => e.currentTarget.style.borderColor = 'var(--accent-cyan)'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-color)'}>
                    <Download size={24} color="var(--accent-cyan)" />
                    Export JSON
                </button>
            </div>
            {jiraStatus && (
                <div style={{ textAlign: 'center', marginTop: '0.75rem', fontSize: '0.85rem', color: jiraStatus.ok ? '#00ff94' : '#ef4444' }}>
                    {jiraStatus.msg}
                </div>
            )}
            {slackStatus && (
                <div style={{ textAlign: 'center', marginTop: '0.5rem', fontSize: '0.85rem', color: slackStatus.ok ? '#00ff94' : '#ef4444' }}>
                    {slackStatus.msg}
                </div>
            )}
            {teamsStatus && (
                <div style={{ textAlign: 'center', marginTop: '0.5rem', fontSize: '0.85rem', color: teamsStatus.ok ? '#00ff94' : '#ef4444' }}>
                    {teamsStatus.msg}
                </div>
            )}
            {siemStatus && (
                <div style={{ textAlign: 'center', marginTop: '0.5rem', fontSize: '0.85rem', color: siemStatus.ok ? '#00ff94' : '#ef4444' }}>
                    {siemStatus.msg}
                </div>
            )}
            {emailStatus && (
                <div style={{ textAlign: 'center', marginTop: '0.5rem', fontSize: '0.85rem', color: emailStatus.ok ? '#00ff94' : '#ef4444' }}>
                    {emailStatus.msg}
                </div>
            )}
        </div>
    );
}