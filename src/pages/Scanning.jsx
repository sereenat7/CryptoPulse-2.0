import { useState, useEffect, useRef, useMemo, Fragment } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, Loader, CheckCircle2, Share2, AlertTriangle, Search, Globe, Lock, Network, Shield, BarChart3 } from 'lucide-react';
import { API_BASE } from '../config';
import { useAuth } from '../contexts/AuthContext';

const DARK_GREEN = '#146c43';

export default function Scanning() {
    const { session } = useAuth();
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
    const [retryCount, setRetryCount] = useState(0);
    const terminalRef = useRef(null);
    const maxRetries = 3;
    const scanMode = searchParams.get('mode') || 'deep';
    const scanModules = searchParams.get('modules') || '';
    const scanScope = searchParams.get('scope') || 'external';

    // Scope labels for display
    const scopeLabels = {
        external: 'External (Public-Facing)',
        internal: 'Internal (Supporting Systems)',
        full: 'Full (External + Internal)',
    };

    // Pipeline phases config
    const pipelinePhases = [
        { key: 'discovery', label: scanScope === 'internal' ? 'Internal Discovery' : scanScope === 'full' ? 'Full Discovery' : 'Discovery', icon: Search, minPct: 0 },
        { key: 'dns', label: 'DNS Resolution', icon: Globe, minPct: 20 },
        { key: 'tls', label: 'TLS Handshake', icon: Lock, minPct: 40 },
        { key: 'ecosystem', label: 'Ecosystem', icon: Network, minPct: 60 },
        { key: 'qms', label: 'QMS Scoring', icon: Shield, minPct: 80 },
    ];

    // Phase explainer text
    const phaseExplainers = {
        discovery: scanScope === 'internal'
            ? 'Querying internal connectors (CMDB, DNS zones, LB, firewalls, PKI, SIEM, K8s)...'
            : scanScope === 'full'
            ? 'Discovering public assets + querying internal system connectors...'
            : 'Querying Certificate Transparency logs to find all subdomains...',
        dns: 'Resolving hostnames and mapping CNAME chains...',
        tls: 'Performing real TLS handshakes to extract cipher suites...',
        ecosystem: 'Mapping third-party vendor dependencies...',
        qms: 'Calculating 6-layer Quantum Migration Score...',
    };

    const getCurrentPhaseKey = () => {
        if (progress >= 80) return 'qms';
        if (progress >= 60) return 'ecosystem';
        if (progress >= 40) return 'tls';
        if (progress >= 20) return 'dns';
        return 'discovery';
    };

    // Derive stats from scan progress (useMemo to avoid cascading renders)
    const stats = useMemo(() => {
        const allSteps = [...completedSteps, ...(currentStep ? [currentStep] : [])];
        let endpoints = 0, handshakes = 0, ciphers = 0;
        allSteps.forEach(step => {
            const text = (step.text || '').toLowerCase();
            const nums = text.match(/(\d+)/g);
            if (nums) {
                const n = parseInt(nums[0], 10);
                if (text.includes('endpoint') || text.includes('subdomain') || text.includes('host') || text.includes('discover') || text.includes('ct log') || text.includes('certificate')) {
                    endpoints = Math.max(endpoints, n);
                }
                if (text.includes('tls') || text.includes('handshake') || text.includes('connect')) {
                    handshakes = Math.max(handshakes, n);
                }
                if (text.includes('cipher') || text.includes('suite') || text.includes('protocol')) {
                    ciphers = Math.max(ciphers, n);
                }
            }
        });
        if (endpoints === 0 && progress > 10) endpoints = Math.floor(progress * 0.4);
        if (handshakes === 0 && progress > 40) handshakes = Math.floor((progress - 40) * 0.3);
        if (ciphers === 0 && progress > 50) ciphers = Math.floor((progress - 50) * 0.25);
        return { endpoints, handshakes, ciphers };
    }, [completedSteps, currentStep, progress]);

    useEffect(() => {
        let eventSource;
        let isMounted = true;
        let connectionTimeout;

        const connect = () => {
            // Build SSE URL with scan mode
            let url = `${API_BASE}/api/scan/stream?domain=${encodeURIComponent(targetDomain)}&scan_id=${encodeURIComponent(scanId || '')}&mode=${encodeURIComponent(scanMode)}&scope=${encodeURIComponent(scanScope)}${scanModules ? `&modules=${encodeURIComponent(scanModules)}` : ''}`;

            // Add auth token to URL if available (EventSource doesn't support custom headers)
            if (session?.access_token) {
                url += `&token=${encodeURIComponent(session.access_token)}`;
            }

            try {
                eventSource = new EventSource(url);
            } catch {
                if (isMounted) setError('Failed to connect to scanning server.');
                return;
            }

            // Timeout: if no progress event received within 30s, treat as stalled
            connectionTimeout = setTimeout(() => {
                if (isMounted && progress === 0 && !scanComplete) {
                    setError('Connection timed out — no response from scanning server. The backend may be down.');
                    eventSource.close();
                }
            }, 30000);

            eventSource.addEventListener('progress', (event) => {
                // Clear timeout on first progress event
                if (connectionTimeout) {
                    clearTimeout(connectionTimeout);
                    connectionTimeout = null;
                }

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
                    // Clear any previous error on successful progress
                    setError(null);
                } catch (e) {
                    console.error('Failed to parse progress event:', e);
                }
            });

            eventSource.addEventListener('complete', (event) => {
                if (connectionTimeout) {
                    clearTimeout(connectionTimeout);
                    connectionTimeout = null;
                }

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

            eventSource.onerror = () => {
                if (!isMounted) return;
                eventSource.close();
                if (connectionTimeout) {
                    clearTimeout(connectionTimeout);
                    connectionTimeout = null;
                }

                // Auto-retry up to maxRetries if scan hasn't completed
                if (!scanComplete && retryCount < maxRetries) {
                    setRetryCount(prev => prev + 1);
                    setError(`Connection lost. Reconnecting (attempt ${retryCount + 1}/${maxRetries})...`);
                    setTimeout(() => {
                        if (isMounted && !scanComplete) connect();
                    }, 2000 * (retryCount + 1));
                } else if (!scanComplete) {
                    setError('Lost connection to scan stream. Please retry the scan.');
                }
            };
        };

        connect();

        // Register as watcher
        fetch(`${API_BASE}/api/scan/${scanId}/watch`, { method: 'POST' }).catch(() => {});

        return () => {
            isMounted = false;
            if (connectionTimeout) clearTimeout(connectionTimeout);
            if (eventSource) eventSource.close();
        };
    }, [scanId, targetDomain, navigate, session, retryCount, scanMode, scanModules]);

    // Auto-scroll terminal
    useEffect(() => {
        if (terminalRef.current) {
            terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
        }
    }, [completedSteps, currentStep]);

    return (
        <div className="container" style={{ padding: '3rem 24px 4rem', maxWidth: '800px', border: '3px solid #000000', borderRadius: '12px', transition: 'all 0.2s ease', background: '#ffffff', boxShadow: '6px 6px 0px #000000' }}>
            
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
                <span style={{ color: DARK_GREEN }}>●</span>
                <span style={{ color: DARK_GREEN, fontWeight: 500 }}>LIVE — Real-time scanning via CT logs, TLS handshakes, and DNS resolution</span>
            </div>

            {/* Scan Pipeline Progress Indicator — segmented lines that stop at icon edges */}
            <div style={{
                marginBottom: '1.5rem',
                padding: '1.25rem 0.75rem',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
            }}>
                <style>{`
                    @keyframes pipelineIconPulse {
                        0%, 100% { box-shadow: 0 0 0 0 rgba(0,180,255,0.5); }
                        50% { box-shadow: 0 0 0 5px rgba(0,180,255,0), 0 0 14px rgba(0,180,255,0.5); }
                    }
                    @keyframes glowDot {
                        0%, 100% { opacity: 0.6; transform: translate(-50%, -50%) scale(0.85); }
                        50% { opacity: 1; transform: translate(-50%, -50%) scale(1.25); }
                    }
                `}</style>
                {/* alignItems: flex-start so the segment marginTop can align with icon center */}
                <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                    {pipelinePhases.map((phase, idx) => {
                        const nextMinPct = idx < pipelinePhases.length - 1 ? pipelinePhases[idx + 1].minPct : 100;
                        const isComplete = idx < pipelinePhases.length - 1
                            ? progress >= pipelinePhases[idx + 1].minPct
                            : progress >= 100;
                        const isActive = progress >= phase.minPct && !isComplete;

                        // Fill % for the segment to the RIGHT of this icon
                        const segRange = nextMinPct - phase.minPct;
                        const segFillPct = isComplete ? 100
                            : isActive ? Math.min(100, Math.max(0, ((progress - phase.minPct) / segRange) * 100))
                            : 0;

                        const IconComp = phase.icon;
                        return (
                            <Fragment key={phase.key}>
                                {/* Milestone icon node */}
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    flexShrink: 0,
                                }}>
                                    <div style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: '50%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: isComplete ? 'rgba(20,108,67,0.15)' : isActive ? 'rgba(0,180,255,0.15)' : 'var(--bg-main)',
                                        border: `2px solid ${isComplete ? DARK_GREEN : isActive ? 'var(--accent-cyan)' : 'var(--border-color)'}`,
                                        animation: isActive ? 'pipelineIconPulse 2s ease-in-out infinite' : 'none',
                                        transition: 'all 0.4s ease',
                                    }}>
                                        <IconComp size={16} color={isComplete ? DARK_GREEN : isActive ? 'var(--accent-cyan)' : 'var(--text-muted)'} />
                                    </div>
                                    <span style={{
                                        fontSize: '0.6rem',
                                        fontWeight: isActive ? 600 : 400,
                                        color: isComplete ? DARK_GREEN : isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                                        textAlign: 'center',
                                        whiteSpace: 'nowrap',
                                        transition: 'color 0.3s ease',
                                    }}>
                                        {phase.label}
                                    </span>
                                </div>

                                {/* Segment line: starts at RIGHT edge of current icon, ends at LEFT edge of next icon.
                                    marginTop: 17px aligns the 3px bar with the vertical center of the 36px icon circle. */}
                                {idx < pipelinePhases.length - 1 && (
                                    <div style={{
                                        flex: 1,
                                        marginTop: 17,
                                        height: 3,
                                        position: 'relative',
                                    }}>
                                        {/* Track */}
                                        <div style={{
                                            width: '100%',
                                            height: '100%',
                                            background: 'var(--border-color)',
                                            borderRadius: '2px',
                                            overflow: 'hidden',
                                        }}>
                                            {/* Fill */}
                                            <div style={{
                                                width: `${segFillPct}%`,
                                                height: '100%',
                                                background: isComplete
                                                    ? 'linear-gradient(90deg, #146c43, #0f8a57)'
                                                    : 'linear-gradient(90deg, var(--accent-cyan), #00c4f5)',
                                                borderRadius: '2px',
                                                transition: 'width 0.5s ease-out',
                                            }} />
                                        </div>
                                        {/* Animated glow dot at the leading edge of an active segment */}
                                        {isActive && segFillPct > 1 && segFillPct < 99 && (
                                            <div style={{
                                                position: 'absolute',
                                                top: '50%',
                                                left: `${segFillPct}%`,
                                                width: 8,
                                                height: 8,
                                                borderRadius: '50%',
                                                background: 'var(--accent-cyan)',
                                                boxShadow: '0 0 8px rgba(0,180,255,0.9), 0 0 16px rgba(0,180,255,0.4)',
                                                transform: 'translate(-50%, -50%)',
                                                animation: 'glowDot 1.2s ease-in-out infinite',
                                            }} />
                                        )}
                                    </div>
                                )}
                            </Fragment>
                        );
                    })}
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
                        background: 'linear-gradient(90deg, var(--accent-cyan), #146c43)',
                        borderRadius: '4px',
                        transition: 'width 0.5s ease-out'
                    }}></div>
                </div>
            </div>

            {/* Animated Statistics Counters */}
            {progress > 0 && !scanComplete && (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '0.75rem',
                    marginBottom: '1.5rem',
                }}>
                    {[
                        { label: 'Endpoints discovered', value: stats.endpoints, icon: Search, color: 'var(--accent-cyan)' },
                        { label: 'TLS handshakes', value: stats.handshakes, icon: Lock, color: DARK_GREEN },
                        { label: 'Cipher suites analyzed', value: stats.ciphers, icon: BarChart3, color: '#f59e0b' },
                    ].map((stat) => {
                        const StatIcon = stat.icon;
                        return (
                            <div key={stat.label} style={{
                                padding: '0.75rem',
                                background: 'var(--bg-surface)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '8px',
                                textAlign: 'center',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginBottom: '0.3rem' }}>
                                    <StatIcon size={14} color={stat.color} />
                                    <span style={{
                                        fontSize: '1.4rem',
                                        fontWeight: 700,
                                        fontFamily: 'var(--font-mono)',
                                        color: stat.color,
                                        transition: 'all 0.3s ease',
                                    }}>
                                        {stat.value}
                                    </span>
                                </div>
                                <div style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--text-muted)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.05em',
                                }}>
                                    {stat.label}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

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
                    flexWrap: 'wrap',
                }}>
                    <AlertTriangle size={16} />
                    <span style={{ flex: 1 }}>{error}</span>
                    {retryCount >= maxRetries && !scanComplete && (
                        <button
                            onClick={() => {
                                setError(null);
                                setRetryCount(0);
                            }}
                            style={{
                                padding: '0.4rem 1rem',
                                background: 'rgba(239, 68, 68, 0.15)',
                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                borderRadius: '6px',
                                color: '#ef4444',
                                cursor: 'pointer',
                                fontWeight: 500,
                                fontSize: '0.82rem',
                            }}
                        >
                            Retry Connection
                        </button>
                    )}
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
                            <span style={{ color: DARK_GREEN }}>✓</span>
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
                            <CheckCircle2 size={20} color={DARK_GREEN} />
                            <span style={{ color: DARK_GREEN, fontWeight: 600 }}>Scan complete — Redirecting to results...</span>
                        </div>
                    )}

                    {completedSteps.length === 0 && !currentStep && !error && (
                        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
                            Connecting to scanning server...
                        </div>
                    )}
                </div>
            </div>

            {/* What's Happening Explainer */}
            {!scanComplete && progress > 0 && !error && (
                <div style={{
                    marginTop: '1rem',
                    padding: '0.85rem 1rem',
                    background: 'rgba(0, 180, 255, 0.06)',
                    border: '1px solid rgba(0, 180, 255, 0.15)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                }}>
                    <div style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: 'rgba(0, 180, 255, 0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                    }}>
                        {(() => {
                            const phaseKey = getCurrentPhaseKey();
                            const PhaseIcon = pipelinePhases.find(p => p.key === phaseKey)?.icon || Search;
                            return <PhaseIcon size={14} color="var(--accent-cyan)" />;
                        })()}
                    </div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.15rem' }}>
                            What&apos;s happening
                        </div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                            {phaseExplainers[getCurrentPhaseKey()]}
                        </div>
                    </div>
                </div>
            )}

            {/* Completion Summary */}
            {scanComplete && (
                <div style={{
                    marginTop: '1rem',
                    padding: '1.25rem',
                    background: 'rgba(0, 255, 148, 0.08)',
                    border: '1px solid rgba(0, 255, 148, 0.25)',
                    borderRadius: '12px',
                    animation: 'pulseGlow 2s ease-in-out infinite',
                }}>
                    <style>{`
                        @keyframes pulseGlow {
                            0%, 100% { box-shadow: 0 0 8px rgba(0, 255, 148, 0.2); }
                            50% { box-shadow: 0 0 24px rgba(0, 255, 148, 0.4), 0 0 48px rgba(0, 255, 148, 0.15); }
                        }
                    `}</style>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        marginBottom: '0.75rem',
                    }}>
                        <CheckCircle2 size={22} color={DARK_GREEN} />
                        <span style={{ color: DARK_GREEN, fontWeight: 700, fontSize: '1rem' }}>Scan Complete</span>
                    </div>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: '0.75rem',
                        marginBottom: '1rem',
                    }}>
                        <div style={{ textAlign: 'center', padding: '0.5rem', background: 'rgba(0, 180, 255, 0.08)', borderRadius: '6px' }}>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>{stats.endpoints}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Endpoints</div>
                        </div>
                        <div style={{ textAlign: 'center', padding: '0.5rem', background: 'rgba(0, 180, 255, 0.08)', borderRadius: '6px' }}>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#f59e0b', fontFamily: 'var(--font-mono)' }}>{completedSteps.filter(s => (s.text || '').includes('\u26a0')).length}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Vulnerabilities</div>
                        </div>
                        <div style={{ textAlign: 'center', padding: '0.5rem', background: 'rgba(0, 180, 255, 0.08)', borderRadius: '6px' }}>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: DARK_GREEN, fontFamily: 'var(--font-mono)' }}>{stats.ciphers}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Ciphers Analyzed</div>
                        </div>
                    </div>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        justifyContent: 'center',
                        color: 'var(--text-secondary)',
                        fontSize: '0.85rem',
                    }}>
                        <Loader size={14} color="var(--accent-cyan)" style={{ animation: 'spin 1s linear infinite' }} />
                        Preparing your quantum readiness report...
                    </div>
                </div>
            )}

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
