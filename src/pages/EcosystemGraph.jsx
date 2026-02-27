import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Server, ShieldAlert, Activity } from 'lucide-react';

export default function EcosystemGraph() {
    const { domain } = useParams();
    const [activeNode, setActiveNode] = useState(null);

    const nodes = {
        bank: { id: 'bank', label: domain || 'HDFC.COM', qms: 74, status: 'warning', role: 'Core Banking API' },
        npci: { id: 'npci', label: 'NPCI', qms: 58, status: 'warning', role: 'UPI Switch' },
        kyc: { id: 'kyc', label: 'KYC Provider', qms: 41, status: 'urgent', role: 'Identity Verification' },
        fraud: { id: 'fraud', label: 'Fraud Engine', qms: 62, status: 'warning', role: 'Transaction Analysis' },
        otp: { id: 'otp', label: 'OTP Gateway X', qms: 18, status: 'critical', role: 'SMS Authentication', isSystemic: true },
        cdn: { id: 'cdn', label: 'CDN Provider', qms: 71, status: 'warning', role: 'Edge Caching' }
    };

    const renderNode = (node) => {
        let color = '';
        let glow = '';
        let border = '';

        if (node.status === 'warning') { color = 'var(--status-warning)'; glow = 'rgba(245, 158, 11, 0.1)'; border = 'rgba(245, 158, 11, 0.3)'; }
        if (node.status === 'urgent') { color = '#f97316'; glow = 'rgba(249, 115, 22, 0.1)'; border = 'rgba(249, 115, 22, 0.3)'; }
        if (node.status === 'critical') { color = 'var(--status-critical)'; glow = 'var(--status-critical-glow)'; border = 'rgba(239, 68, 68, 0.5)'; }

        const isHovered = activeNode === node.id;
        const isCritical = node.status === 'critical';

        return (
            <div
                className={`glass-panel ${isCritical ? 'critical-pulse' : ''}`}
                onMouseEnter={() => setActiveNode(node.id)}
                onMouseLeave={() => setActiveNode(null)}
                style={{
                    padding: '1rem',
                    width: '200px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    cursor: 'pointer',
                    border: `1px solid ${isHovered ? color : border}`,
                    background: isHovered ? glow : 'var(--bg-surface)',
                    transform: isHovered ? 'scale(1.05)' : 'scale(1)',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                    zIndex: 10
                }}
            >
                <Server size={24} color={color} style={{ marginBottom: '0.5rem' }} />
                <div style={{ fontWeight: 600, fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.25rem', textAlign: 'center' }}>
                    {node.label}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(0,0,0,0.4)', padding: '2px 8px', borderRadius: '100px', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>QMS:</span>
                    <span style={{ fontWeight: 700, color, fontSize: '0.9rem' }}>{node.qms}</span>
                </div>

                {node.isSystemic && (
                    <div style={{ position: 'absolute', top: '-12px', left: '50%', transform: 'translateX(-50%)', background: 'var(--status-critical)', color: 'white', fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: '100px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <ShieldAlert size={10} /> SYSTEMIC RISK
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="container" style={{ paddingBottom: '3rem' }}>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <Link to={`/results/${domain}`} className="btn btn-outline" style={{ border: 'none', padding: '0.5rem' }}>
                    <ArrowLeft size={18} /> Back to Dashboard
                </Link>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontFamily: 'var(--font-mono)' }}>
                    Risk Mapper v2.0
                </div>
            </div>

            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>Ecosystem Cryptographic Risk Graph</h1>
                <p style={{ color: 'var(--text-secondary)' }}>Identifying systemic vulnerabilities across third-party dependencies.</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '2rem' }}>

                {/* Graph Area */}
                <div className="glass-panel cyber-grid" style={{ padding: '3rem', position: 'relative', minHeight: '600px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    <div className="scanline"></div>

                    {/* SVG Lines for connections */}
                    <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }}>
                        <defs>
                            <linearGradient id="grad-urgent" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#f97316" stopOpacity="0.5" />
                                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.5" />
                            </linearGradient>
                            <linearGradient id="grad-critical" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.5" />
                                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.8" />
                            </linearGradient>
                        </defs>

                        {/* Center cross lines */}
                        <line x1="50%" y1="20%" x2="50%" y2="50%" stroke="rgba(245, 158, 11, 0.4)" strokeWidth="2" className="data-line" />
                        <line x1="20%" y1="50%" x2="50%" y2="50%" stroke="url(#grad-urgent)" strokeWidth="3" className="data-line" />
                        <line x1="80%" y1="50%" x2="50%" y2="50%" stroke="rgba(245, 158, 11, 0.4)" strokeWidth="2" className="data-line" />

                        {/* Bottom branch lines */}
                        <line x1="50%" y1="50%" x2="50%" y2="65%" stroke="rgba(245, 158, 11, 0.4)" strokeWidth="2" className="data-line" />
                        <line x1="30%" y1="65%" x2="70%" y2="65%" stroke="rgba(245, 158, 11, 0.4)" strokeWidth="2" className="data-line" />
                        <line x1="30%" y1="65%" x2="30%" y2="80%" stroke="url(#grad-critical)" strokeWidth="4" className="critical-pulse data-line" />
                        <line x1="70%" y1="65%" x2="70%" y2="80%" stroke="rgba(245, 158, 11, 0.4)" strokeWidth="2" className="data-line" />
                    </svg>

                    {/* Nodes Positioning */}
                    <div style={{ position: 'absolute', top: '10%', left: '50%', transform: 'translateX(-50%)' }}>
                        {renderNode(nodes.npci)}
                    </div>

                    <div style={{ position: 'absolute', top: '50%', left: '20%', transform: 'translate(-50%, -50%)' }}>
                        {renderNode(nodes.kyc)}
                    </div>

                    <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 20 }}>
                        {renderNode(nodes.bank)}
                    </div>

                    <div style={{ position: 'absolute', top: '50%', left: '80%', transform: 'translate(-50%, -50%)' }}>
                        {renderNode(nodes.fraud)}
                    </div>

                    <div style={{ position: 'absolute', top: '80%', left: '30%', transform: 'translate(-50%, -50%)' }}>
                        {renderNode(nodes.otp)}

                        <div style={{ marginTop: '1.5rem', textAlign: 'center', background: 'rgba(0,0,0,0.5)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', whiteSpace: 'nowrap' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>← ALSO CONNECTED TO →</div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>SBI / Axis / Kotak / Yes Bank / IDFC</div>
                        </div>
                    </div>

                    <div style={{ position: 'absolute', top: '80%', left: '70%', transform: 'translate(-50%, -50%)' }}>
                        {renderNode(nodes.cdn)}
                    </div>
                </div>

                {/* Sidebar Info Panel */}
                <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ fontSize: '1.1rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
                        Node Inspector
                    </h3>

                    {activeNode ? (
                        <div style={{ animation: 'fade-in-up 0.2s ease' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                                <Server size={20} color="var(--accent-blue)" />
                                <span style={{ fontWeight: 600, fontSize: '1.2rem' }}>{nodes[activeNode].label}</span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                <div>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.15rem' }}>ROLE</div>
                                    <div style={{ color: 'var(--text-primary)' }}>{nodes[activeNode].role}</div>
                                </div>

                                <div>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.15rem' }}>QMS SCORE</div>
                                    <div style={{
                                        fontSize: '1.25rem',
                                        fontWeight: 700,
                                        color: nodes[activeNode].status === 'critical' ? 'var(--status-critical)' :
                                            nodes[activeNode].status === 'urgent' ? '#f97316' :
                                                'var(--status-warning)'
                                    }}>
                                        {nodes[activeNode].qms}
                                    </div>
                                </div>

                                {nodes[activeNode].isSystemic && (
                                    <div style={{ marginTop: '0.5rem', padding: '1rem', background: 'var(--status-critical-glow)', border: '1px solid var(--status-critical)', borderRadius: '8px' }}>
                                        <div style={{ color: '#ff6b6b', fontWeight: 600, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <Activity size={16} /> Systemic Threat
                                        </div>
                                        This node creates cross-institutional risk. RSA-2048 detected on TLS 1.2 on authentication endpoint.
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center', gap: '1rem' }}>
                            <Activity size={32} style={{ opacity: 0.5 }} />
                            <p style={{ fontSize: '0.9rem' }}>Hover over any node in the graph to inspect its cryptographic posture and risk details.</p>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}
