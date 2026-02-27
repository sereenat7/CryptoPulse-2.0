import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const SCAN_STEPS = [
    { id: 1, text: 'TLS handshake initiated', delay: 800, isPending: false },
    { id: 2, text: 'Cipher suite negotiation captured', delay: 1500, isPending: false },
    { id: 3, text: 'Certificate chain extracted — RSA-2048', delay: 2200, isPending: false },
    { id: 4, text: 'Subdomain scan — 47 endpoints discovered', delay: 3500, isPending: false },
    { id: 5, text: 'Algorithm footprint mapping...', delay: 5000, isPending: true },
    { id: 6, text: 'Certificate Transparency log search...', delay: 6500, isPending: true },
    { id: 7, text: 'Ecosystem vendor mapping — NPCI, gateways...', delay: 8000, isPending: true },
    { id: 8, text: 'Confidentiality Horizon calculation...', delay: 9500, isPending: true }
];

export default function Scanning() {
    const { domain } = useParams();
    const navigate = useNavigate();
    const targetDomain = domain || 'hdfc.com';

    const [steps, setSteps] = useState(() =>
        SCAN_STEPS.map(step => ({
            id: step.id,
            text: step.id === 1 ? `${step.text} — api.${targetDomain}` : step.text,
            isActive: false,
            isPending: step.isPending
        }))
    );

    const [timeLeft, setTimeLeft] = useState(28);

    useEffect(() => {
        // Start SSE stream connection to our new Python Backend
        const eventSource = new EventSource(`http://127.0.0.1:8000/api/scan/stream?domain=${encodeURIComponent(targetDomain)}`);

        eventSource.addEventListener('message', (event) => {
            try {
                const data = JSON.parse(event.data);
                const stepId = parseInt(data.step_id, 10);

                setSteps(prevSteps =>
                    prevSteps.map(step =>
                        step.id === stepId
                            ? { ...step, isActive: true, isPending: false, text: data.text }
                            : step
                    )
                );
            } catch (e) {
                console.error("Error parsing SSE data", e);
            }
        });

        eventSource.addEventListener('complete', () => {
            eventSource.close();
            setTimeout(() => {
                navigate(`/results/${encodeURIComponent(targetDomain)}`);
            }, 800);
        });

        eventSource.onerror = (err) => {
            console.error("SSE Error:", err);
            eventSource.close();
            // Fallback if backend isn't running
            setTimeout(() => navigate(`/results/${encodeURIComponent(targetDomain)}`), 4000);
        };

        // Keep the simulated countdown the same
        const countdownTimer = setInterval(() => {
            setTimeLeft(prev => prev <= 1 ? 0 : prev - 1);
        }, 1000);

        return () => {
            eventSource.close();
            clearInterval(countdownTimer);
        };
    }, [targetDomain, navigate]);


    return (
        <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '4rem' }}>

            <div style={{ width: '100%', maxWidth: '700px', border: '1px solid var(--border-color)', padding: '0', background: 'transparent', fontFamily: 'var(--font-mono)' }}>

                {/* Terminal Header */}
                <div style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                    CryptoPulse  /  Scanning {targetDomain}
                </div>

                {/* Terminal Body */}
                <div style={{ padding: '2rem', minHeight: '380px', fontSize: '1rem' }}>
                    {steps.map((step) => {
                        if (!step.isActive) return null;

                        return (
                            <div key={step.id} style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem',
                                marginBottom: '0.75rem',
                                color: 'var(--text-primary)',
                            }}>
                                <span style={{ fontSize: '1.2rem', minWidth: '24px' }}>
                                    {step.isPending ? '⏳' : '✅'}
                                </span>
                                <span>{step.text}</span>
                            </div>
                        );
                    })}
                </div>

                {/* Progress Footer */}
                <div style={{ padding: '1.5rem', borderTop: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                    <span>Estimated completion: {timeLeft} seconds</span>
                </div>
            </div>

        </div>
    );
}
