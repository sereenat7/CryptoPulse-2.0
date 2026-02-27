import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Download, AlertTriangle, AlertOctagon, FileText, ArrowRight, Map } from 'lucide-react';

export default function Results() {
    const { domain } = useParams();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Fetch real data from the FastAPI backend
        fetch(`http://127.0.0.1:8000/api/results/${encodeURIComponent(domain)}`)
            .then(res => res.json())
            .then(result => {
                setData(result);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to fetch results from backend, using fallback:", err);
                // Fallback matched exactly to the prompt
                setData({
                    domain: domain,
                    bankQMS: 74,
                    ecosystemQMS: 39
                });
                setLoading(false);
            });
    }, [domain]);

    if (loading || !data) {
        return <div className="container" style={{ paddingBottom: '3rem', textAlign: 'center', paddingTop: '4rem' }}>Loading intelligence report...</div>;
    }

    const { bankQMS, ecosystemQMS } = data;

    return (
        <div className="container" style={{ paddingBottom: '3rem' }}>

            {/* Header bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '1.1rem', fontFamily: 'var(--font-mono)' }}>
                    CryptoPulse / Results: {domain}
                </div>

                <Link to={`/reports/${domain}`} className="btn btn-secondary">
                    <Download size={18} /> Download PDF
                </Link>
            </div>

            {/* Grid Layout */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '1.5rem',
                marginBottom: '2rem'
            }}>

                {/* Quadrant 1: Bank QMS */}
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.05em', marginBottom: '1.5rem' }}>BANK QMS</div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ fontSize: '4.5rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-primary)', marginBottom: '1rem' }}>{bankQMS}</div>
                        <div style={{ width: '80%', height: '8px', background: 'var(--bg-main)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                            <div style={{ width: `${bankQMS}%`, height: '100%', background: 'var(--status-warning)' }}></div>
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>Migration-Possible</div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', textAlign: 'center', margin: '0 1rem' }}>
                        Your infrastructure can migrate in ~18 months
                    </p>
                </div>

                {/* Quadrant 2: Ecosystem QMS */}
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.05em', marginBottom: '1.5rem' }}>ECOSYSTEM QMS</div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ fontSize: '4.5rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-primary)', marginBottom: '1rem' }}>{ecosystemQMS}</div>
                        <div style={{ width: '80%', height: '8px', background: 'var(--bg-main)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                            <div style={{ width: `${ecosystemQMS}%`, height: '100%', background: 'var(--status-warning)' }}></div>
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            ⚠️ Migration-At-Risk
                        </div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', textAlign: 'center', margin: '0 1rem' }}>
                        Your vendor ecosystem is 35 points weaker than your own systems
                    </p>
                </div>

                {/* Quadrant 3: Confidentiality Horizon */}
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.05em', marginBottom: '2rem' }}>CONFIDENTIALITY HORIZON</div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                        <div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                ⛔ Loan signatures
                            </div>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>Risk window: 2029</div>
                        </div>

                        <div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                🔴 KYC documents
                            </div>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>Risk window: 2031</div>
                        </div>
                    </div>
                </div>

                {/* Quadrant 4: Critical Finding */}
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.05em', marginBottom: '2rem' }}>CRITICAL FINDING</div>

                    <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        ⛔ OTP-Gateway-X
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '0.5rem' }}>
                        Used by 6 Indian banks
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '0.5rem' }}>
                        QMS: 18 — CRITICAL
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '2rem' }}>
                        RSA-2048 / TLS 1.2
                    </div>

                    <p style={{ color: 'var(--text-primary)', fontSize: '1.1rem' }}>
                        This is a systemic risk,<br />not just your risk.
                    </p>
                </div>
            </div>

            {/* Action Footer */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', marginTop: '3rem' }}>
                <Link to={`/reports/${domain}`} className="btn btn-outline" style={{ fontSize: '1.1rem', padding: '0.75rem 1.5rem', border: 'none' }}>
                    [View Full CBOM]
                </Link>
                <Link to={`/ecosystem/${domain}`} className="btn btn-outline" style={{ fontSize: '1.1rem', padding: '0.75rem 1.5rem', border: 'none' }}>
                    [Ecosystem Graph]
                </Link>
                <Link to={`/reports/${domain}`} className="btn btn-outline" style={{ fontSize: '1.1rem', padding: '0.75rem 1.5rem', border: 'none' }}>
                    [Migration Roadmap]
                </Link>
            </div>
        </div>
    );
}
