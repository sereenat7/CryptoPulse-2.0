import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, Loader, CheckCircle2, Share2, AlertTriangle } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function Scanning() {
    const { scanId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    
    const domainFromParam = searchParams.get('domain');
    const targetDomain = domainFromParam || 'example.com';

    const [completedSteps, setCompletedSteps] = useState([]);
    const [currentStep, setCurrentStep] = useState(null);
    const [progress, setProgress] = useState(0);
    const [watchers, setWatchers] = useState(1);
    const [scanComplete, setScanComplete] = useState(false);
    const [error, setError] = useState(null);
    const terminalRef = useRef(null);

    useEffect(() => {
        // Connect to real SSE scan stream from backend
        const url = `${API_BASE}/api/scan/stream?domain=${encodeURIComponent(targetDomain)}&scan_id=${encodeURIComponent(scanId || '')}`;
        
        let eventSource;
        let isMounted = true;
        
        try {
            eventSource = new EventSource(url);
        } catch (_err) {
            setTimeout(() => {
                if (isMounted) setError('Failed to connect to scanning server');
            }, 0);
            return;
        }

        eventSource.addEventListener('progress', (event) => {
            try {
                const data = JSON.parse(event.data);
                
                // Move current step to completed
                setCurrentStep(prev => {
                    if (prev) {
                        setCompletedSteps(steps => [...steps, prev]);
                    }
                    return {
                        id: data.step_id,
                        text: data.text,
                        timestamp: data.timestamp,
                    };
                });
                
                setProgress(data.progress);
                if (data.watchers) setWatchers(data.watchers);
            } catch (e) {
                console.error('Failed to parse progress event:', e);
            }
        });

        eventSource.addEventListener('complete', (event) => {
            try {
                const data = JSON.parse(event.data);
                
                // Mark final step as completed
                setCurrentStep(prev => {
                    if (prev) {
                        setCompletedSteps(steps => [...steps, prev]);
                    }
                    return null;
                });
                
                setScanComplete(true);
                setProgress(100);
                
                // Navigate to results after a brief moment
                setTimeout(() => {
                    const resultsScanId = data.scanId || scanId;
                    const resultsDomain = data.domain || targetDomain;
                    navigate(`/results/${resultsScanId}?domain=${encodeURIComponent(resultsDomain)}`);
                }, 2000);
            } catch (e) {
                console.error('Failed to parse complete event:', e);
            }
        });

        eventSource.onerror = (err) => {
            console.error('SSE error:', err);
            eventSource.close();
        };

        // Register as watcher
        fetch(`${API_BASE}/api/scan/${scanId}/watch`, { method: 'POST' }).catch(() => {});

        return () => {
            isMounted = false;
            eventSource.close();
        };
    }, [scanId, targetDomain, navigate]);

    // Auto-scroll terminal
    useEffect(() => {
        if (terminalRef.current) {
            terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
        }
    }, [completedSteps, currentStep]);

    return (
        <div className="container cyber-hover" style={{ padding: '3rem 24px 4rem', maxWidth: '800px', border: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '12px', transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            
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
                    <Eye size={16} color="var(--accent-cyan)" />
                    <span style={{ color: 'var(--text-secondary)' }}>{watchers} watching</span>
                </div>
            </div>

            {/* Live Data Banner */}
            <div style={{
                padding: '0.75rem 1rem',
                background: 'rgba(0, 255, 148, 0.08)',
                border: '1px solid rgba(0, 255, 148, 0.2)',
                borderRadius: '8px',
                marginBottom: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.85rem',
            }}>
                <span style={{ color: '#00ff94' }}>●</span>
                <span style={{ color: '#00ff94', fontWeight: 500 }}>LIVE — Real-time scanning via CT logs, TLS handshakes, and DNS resolution</span>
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

            {/* Error Banner */}
            {error && (
                <div style={{
                    padding: '1rem',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '8px',
                    marginBottom: '1.5rem',
                    color: '#ef4444',
                    fontSize: '0.9rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                }}>
                    <AlertTriangle size={16} /> {error}
                </div>
            )}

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
                <div 
                    ref={terminalRef}
                    style={{ 
                        padding: '1.5rem',
                        minHeight: '400px',
                        maxHeight: '500px',
                        overflowY: 'auto',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.85rem',
                        lineHeight: 1.8
                    }}
                >
                    {completedSteps.map((step, index) => (
                        <div key={`completed-${index}`} style={{ 
                            display: 'flex', 
                            gap: '1rem',
                            marginBottom: '0.5rem'
                        }}>
                            <span style={{ color: 'var(--text-muted)', minWidth: '70px' }}>
                                {step.timestamp || '--:--:--'}
                            </span>
                            <span style={{ color: '#00ff94' }}>✓</span>
                            <span style={{ color: step.text?.includes('⚠') ? '#f59e0b' : 'var(--text-secondary)' }}>
                                {step.text}
                            </span>
                        </div>
                    ))}
                    
                    {currentStep && (
                        <div style={{ 
                            display: 'flex', 
                            gap: '1rem',
                            marginBottom: '0.5rem'
                        }}>
                            <span style={{ color: 'var(--text-muted)', minWidth: '70px' }}>
                                {currentStep.timestamp || '--:--:--'}
                            </span>
                            <Loader size={14} color="#f59e0b" style={{ animation: 'spin 1s linear infinite' }} />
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
                            <CheckCircle2 size={20} color="#00ff94" />
                            <span style={{ color: '#00ff94', fontWeight: 600 }}>Scan complete — Redirecting to results...</span>
                        </div>
                    )}

                    {completedSteps.length === 0 && !currentStep && !error && (
                        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
                            Connecting to scanning server...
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                    <button
                        onClick={() => {
                            navigator.clipboard.writeText(window.location.href);
                            alert('Link copied!');
                        }}
                        className="btn-primary cyber-btn"
                        style={{
                            padding: '0.75rem 1.5rem',
                            background: 'rgba(0, 180, 255, 0.1)',
                            border: '1px solid rgba(0, 180, 255, 0.3)',
                            borderRadius: '8px',
                            color: 'var(--accent-cyan)',
                            cursor: 'pointer',
                            fontWeight: 500,
                            fontSize: '0.9rem',
                            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                            position: 'relative',
                            overflow: 'hidden',
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.2)';
                            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.5)';
                            e.currentTarget.style.boxShadow = '0 0 16px rgba(0, 180, 255, 0.3), inset 0 0 8px rgba(0, 180, 255, 0.1)';
                            e.currentTarget.style.transform = 'translateY(-2px) scale(1.02)';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.1)';
                            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
                            e.currentTarget.style.boxShadow = 'none';
                            e.currentTarget.style.transform = 'none';
                        }}
                    >
                        <Share2 size={15} /> Copy Link
                    </button>
                    {/* QR Code for easy mobile sharing */}
                    <div style={{
                        background: '#fff',
                        padding: '8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}>
                        <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=${encodeURIComponent(window.location.href)}`}
                            alt="QR Code"
                            width={80}
                            height={80}
                            style={{ display: 'block' }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
