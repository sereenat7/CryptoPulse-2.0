import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';

const getScanSteps = (domain) => [
    { id: 1, text: `Querying CT logs for *.${domain}`, delay: 1200 },
    { id: 2, text: 'Certificate Transparency search — 634 subdomains discovered', delay: 2500 },
    { id: 3, text: 'Running subfinder enumeration — 891 total (deduplicated)', delay: 4000 },
    { id: 4, text: 'dnsx resolution — 412 live hosts confirmed', delay: 6000 },
    { id: 5, text: 'httpx fingerprint — 89 API endpoints, 23 legacy, 300 web portals', delay: 8500 },
    { id: 6, text: 'sslyze TLS scan — RSA-2048 dominant across 412 endpoints', delay: 12000 },
    { id: 7, text: 'Certificate chain analysis complete', delay: 14000 },
    { id: 8, text: 'CNAME chain resolution — 14 third-party vendors identified', delay: 16500 },
    { id: 9, text: 'URLScan.io — 6 additional browser-level vendors found', delay: 19000 },
    { id: 10, text: 'Cross-bank contamination check — 3 shared vendors flagged', delay: 21500 },
    { id: 11, text: 'Calculating Quantum Migration Score...', delay: 23000 },
    { id: 12, text: 'CBOM generated (CycloneDX 1.5)', delay: 24500 },
];

export default function Scanning() {
    const { scanId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    
    // Extract domain from scanId or query param
    const domainFromParam = searchParams.get('domain');
    const domainFromId = scanId?.split('-').slice(0, -1).join('.').replace(/-/g, '.');
    const targetDomain = domainFromParam || domainFromId || 'example.com';

    const [completedSteps, setCompletedSteps] = useState([]);
    const [currentStep, setCurrentStep] = useState(null);
    const [progress, setProgress] = useState(0);
    const [watchers, setWatchers] = useState(1);
    const [scanComplete, setScanComplete] = useState(false);

    const SCAN_STEPS = getScanSteps(targetDomain);

    useEffect(() => {
        // Simulate multi-user watching
        const watcherInterval = setInterval(() => {
            if (Math.random() > 0.7) {
                setWatchers(prev => Math.min(prev + 1, 5));
            }
        }, 5000);

        // Run through scan steps
        const startTime = Date.now();
        
        SCAN_STEPS.forEach((step, index) => {
            setTimeout(() => {
                setCurrentStep(step);
                setProgress(Math.round(((index + 1) / SCAN_STEPS.length) * 100));
                
                if (index > 0) {
                    setCompletedSteps(prev => [...prev, SCAN_STEPS[index - 1]]);
                }

                // Final step complete
                if (index === SCAN_STEPS.length - 1) {
                    setTimeout(() => {
                        setCompletedSteps(prev => [...prev, step]);
                        setCurrentStep(null);
                        setScanComplete(true);
                        
                        setTimeout(() => {
                            navigate(`/results/${scanId}?domain=${encodeURIComponent(targetDomain)}`);
                        }, 1500);
                    }, 1500);
                }
            }, step.delay);
        });

        return () => {
            clearInterval(watcherInterval);
        };
    }, [scanId, targetDomain, navigate]);

    const getTimestamp = () => {
        const now = new Date();
        return now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };

    return (
        <div className="container" style={{ padding: '3rem 24px 4rem', maxWidth: '800px' }}>
            
            {/* Header */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: '2rem'
            }}>
                <h1 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Scanning {targetDomain}
                </h1>
                <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '0.5rem',
                    padding: '0.5rem 1rem',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '20px',
                    fontSize: '0.85rem'
                }}>
                    <span style={{ color: 'var(--accent-cyan)' }}>👁</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{watchers} watching</span>
                </div>
            </div>

            {/* Progress Bar */}
            <div style={{ marginBottom: '2rem' }}>
                <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    marginBottom: '0.5rem',
                    fontSize: '0.85rem'
                }}>
                    <span style={{ color: 'var(--text-muted)' }}>Progress</span>
                    <span style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>{progress}%</span>
                </div>
                <div style={{ 
                    height: '8px', 
                    background: 'var(--bg-surface)', 
                    borderRadius: '4px', 
                    overflow: 'hidden' 
                }}>
                    <div style={{ 
                        width: `${progress}%`, 
                        height: '100%', 
                        background: 'linear-gradient(90deg, var(--accent-cyan), #00ff94)',
                        borderRadius: '4px',
                        transition: 'width 0.5s ease-out'
                    }}></div>
                </div>
            </div>

            {/* Terminal Output */}
            <div style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                overflow: 'hidden'
            }}>
                {/* Terminal Header */}
                <div style={{
                    padding: '0.75rem 1rem',
                    background: 'rgba(0, 180, 255, 0.05)',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#ff5f57' }}></span>
                        <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#febc2e' }}></span>
                        <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#28c840' }}></span>
                    </div>
                    <span style={{ 
                        marginLeft: 'auto', 
                        color: 'var(--text-muted)', 
                        fontSize: '0.75rem',
                        fontFamily: 'var(--font-mono)'
                    }}>
                        cryptopulse-scanner — {targetDomain}
                    </span>
                </div>

                {/* Terminal Body */}
                <div style={{ 
                    padding: '1.5rem',
                    minHeight: '400px',
                    maxHeight: '500px',
                    overflowY: 'auto',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.85rem',
                    lineHeight: 1.8
                }}>
                    {completedSteps.map((step, index) => (
                        <div key={step.id} style={{ 
                            display: 'flex', 
                            gap: '1rem',
                            marginBottom: '0.5rem'
                        }}>
                            <span style={{ color: 'var(--text-muted)', minWidth: '70px' }}>
                                {getTimestamp()}
                            </span>
                            <span style={{ color: '#00ff94' }}>✓</span>
                            <span style={{ color: 'var(--text-secondary)' }}>{step.text}</span>
                        </div>
                    ))}
                    
                    {currentStep && (
                        <div style={{ 
                            display: 'flex', 
                            gap: '1rem',
                            marginBottom: '0.5rem'
                        }}>
                            <span style={{ color: 'var(--text-muted)', minWidth: '70px' }}>
                                {getTimestamp()}
                            </span>
                            <span style={{ color: '#f59e0b' }}>⏳</span>
                            <span style={{ color: 'var(--text-primary)' }}>{currentStep.text}</span>
                        </div>
                    )}

                    {scanComplete && (
                        <div style={{ 
                            display: 'flex', 
                            gap: '1rem',
                            marginTop: '1rem',
                            padding: '1rem',
                            background: 'rgba(0, 255, 148, 0.1)',
                            borderRadius: '8px'
                        }}>
                            <span style={{ color: '#00ff94', fontSize: '1.25rem' }}>✅</span>
                            <span style={{ color: '#00ff94', fontWeight: 600 }}>Scan complete — Redirecting to results...</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Share Section */}
            <div style={{ 
                marginTop: '2rem',
                padding: '1.5rem',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem'
            }}>
                <div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 500, marginBottom: '0.25rem' }}>
                        Share this scan with your team
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                        Anyone with the link can watch in real-time
                    </div>
                </div>
                <button
                    onClick={() => {
                        navigator.clipboard.writeText(window.location.href);
                        alert('Link copied!');
                    }}
                    style={{
                        padding: '0.75rem 1.5rem',
                        background: 'rgba(0, 180, 255, 0.1)',
                        border: '1px solid rgba(0, 180, 255, 0.3)',
                        borderRadius: '8px',
                        color: 'var(--accent-cyan)',
                        cursor: 'pointer',
                        fontWeight: 500,
                        fontSize: '0.9rem'
                    }}
                >
                    📤 Copy Link
                </button>
            </div>
        </div>
    );
}
