import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Maximize, AlertTriangle, Monitor, Briefcase, ShieldCheck, CheckCircle2, XCircle } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

const REGULATIONS = [
  { code: 'RBI-CSF', name: 'RBI Cyber Security Framework', thresholdQms: 70, desc: 'Mandates encryption standards for financial data at rest and in transit' },
  { code: 'SEBI-CF', name: 'SEBI Cloud Framework', thresholdQms: 65, desc: 'Cloud security and encryption requirements for market infrastructure' },
  { code: 'NIST-PQC', name: 'NIST PQC Standards (FIPS 203/204)', thresholdQms: 80, desc: 'Post-quantum cryptography migration guidance — ML-KEM, ML-DSA' },
  { code: 'PCI-DSS4', name: 'PCI DSS v4.0', thresholdTls13: 50, desc: 'Payment card industry data security — TLS 1.2+ mandatory' },
  { code: 'CERT-In', name: 'CERT-In Guidelines', thresholdQms: 50, desc: 'Indian CERT incident response and encryption requirements' },
  { code: 'DPDP-2023', name: 'Digital Personal Data Protection Act 2023', thresholdQms: 60, desc: 'Data protection obligations for significant data fiduciaries' },
  { code: 'ISO-27001', name: 'ISO 27001:2022', thresholdQms: 65, desc: 'Information security management — cryptographic controls (A.8.24)' },
];

export default function Presentation() {
  const { scanId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewMode, setViewMode] = useState('executive'); // 'executive' | 'technical'

  useEffect(() => {
    const fetchPresentation = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/presentation/${scanId}`);
        if (response.ok) {
          const result = await response.json();
          setData(result);
        } else {
          setError('Presentation data not available');
        }
      } catch (err) {
        setError('Could not connect to backend.');
      } finally {
        setLoading(false);
      }
    };
    fetchPresentation();
  }, [scanId]);

  // Build augmented slides based on view mode
  const buildSlides = () => {
    if (!data?.slides) return [];
    const baseSlides = data.slides;

    // Regulatory compliance slide (always added)
    const bankQms = data.bankQms ?? data.slides?.[0]?.metrics?.bankQms ?? 0;
    const tls13 = data.tls13Coverage ?? 0;

    const regSlide = {
      slideNumber: baseSlides.length + 1,
      title: 'Regulatory Compliance Status',
      subtitle: 'Mapping against Indian & international frameworks',
      _isRegulatory: true,
      _regulations: REGULATIONS.map(r => {
        const compliant = r.thresholdTls13
          ? tls13 >= r.thresholdTls13
          : bankQms >= r.thresholdQms;
        return { ...r, compliant };
      }),
      _bankQms: bankQms,
    };

    if (viewMode === 'executive') {
      // Executive: summary slides only — filter out deeply technical ones, add regulatory
      const execSlides = baseSlides.map(s => ({
        ...s,
        // Hide raw cipher/protocol detail from exec view
        _techOnly: false,
      }));
      return [...execSlides, regSlide];
    }

    // Technical: include all slides + regulatory + add technical annotation hints
    const techSlides = baseSlides.map(s => ({
      ...s,
      _techOnly: true, // Show additional technical detail
    }));
    return [...techSlides, regSlide];
  };

  const slides = buildSlides();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setCurrentSlide(s => Math.min(s + 1, slides.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlide(s => Math.max(s - 1, 0));
      } else if (e.key === 'Escape') {
        setIsFullscreen(false);
      } else if (e.key === 'f' || e.key === 'F') {
        setIsFullscreen(f => !f);
      } else if (e.key === 't' || e.key === 'T') {
        setViewMode(v => v === 'executive' ? 'technical' : 'executive');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slides.length]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)' }}>Generating board presentation...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem' }}>No Data</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{error}</p>
        <Link to="/enterprise" style={{ color: 'var(--accent-cyan)' }}>Run a scan first</Link>
      </div>
    );
  }

  const slide = slides[currentSlide];

  const containerStyle = isFullscreen
    ? { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, background: '#0a0e17', padding: '2rem', display: 'flex', flexDirection: 'column' }
    : { padding: '2rem 24px 4rem', maxWidth: '1000px', margin: '0 auto' };

  return (
    <div style={containerStyle}>
      {!isFullscreen && (
        <div className="cyber-hover" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem', paddingBottom: '1rem', borderBottom: '2px solid rgba(0, 180, 255, 0.15)', borderRadius: '0' }}>
          <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ArrowLeft size={14} /> Back to results
          </Link>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {/* View Mode Toggle */}
            <div style={{ display: 'flex', borderRadius: '6px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
              <button onClick={() => setViewMode('executive')}
                style={{
                  padding: '0.5rem 0.85rem', border: 'none', cursor: 'pointer', fontSize: '0.8rem',
                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                  background: viewMode === 'executive' ? 'rgba(0, 180, 255, 0.15)' : 'var(--bg-surface)',
                  color: viewMode === 'executive' ? 'var(--accent-cyan)' : 'var(--text-muted)',
                  fontWeight: viewMode === 'executive' ? 600 : 400,
                }}>
                <Briefcase size={13} /> Executive
              </button>
              <button onClick={() => setViewMode('technical')}
                style={{
                  padding: '0.5rem 0.85rem', border: 'none', borderLeft: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem',
                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                  background: viewMode === 'technical' ? 'rgba(0, 255, 148, 0.15)' : 'var(--bg-surface)',
                  color: viewMode === 'technical' ? '#00ff94' : 'var(--text-muted)',
                  fontWeight: viewMode === 'technical' ? 600 : 400,
                }}>
                <Monitor size={13} /> Technical
              </button>
            </div>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>T to toggle · F for fullscreen</span>
            <button onClick={() => setIsFullscreen(true)} style={{ padding: '0.5rem 1rem', background: 'rgba(0, 180, 255, 0.1)', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '6px', color: 'var(--accent-cyan)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Maximize size={14} /> Present
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen toggle bar */}
      {isFullscreen && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden' }}>
            <button onClick={() => setViewMode('executive')}
              style={{ padding: '0.4rem 0.75rem', border: 'none', cursor: 'pointer', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: viewMode === 'executive' ? 'rgba(0, 180, 255, 0.2)' : 'transparent', color: viewMode === 'executive' ? 'var(--accent-cyan)' : 'rgba(255,255,255,0.4)' }}>
              <Briefcase size={12} /> Exec
            </button>
            <button onClick={() => setViewMode('technical')}
              style={{ padding: '0.4rem 0.75rem', border: 'none', borderLeft: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: viewMode === 'technical' ? 'rgba(0, 255, 148, 0.2)' : 'transparent', color: viewMode === 'technical' ? '#00ff94' : 'rgba(255,255,255,0.4)' }}>
              <Monitor size={12} /> Tech
            </button>
          </div>
        </div>
      )}

      {/* Slide */}
      <div style={{
        flex: isFullscreen ? 1 : 'initial',
        background: 'linear-gradient(135deg, #0d1117, #161b22)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: isFullscreen ? '4rem' : '3rem',
        minHeight: isFullscreen ? 'auto' : '500px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
      }}>
        {slide && (
          <>
            {/* Slide header */}
            <div style={{ marginBottom: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
                  Slide {currentSlide + 1} of {slides.length} — CryptoPulse {viewMode === 'executive' ? 'Board' : 'Technical'} Report
                </span>
                <span style={{
                  padding: '2px 8px', borderRadius: '10px', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                  background: viewMode === 'executive' ? 'rgba(0, 180, 255, 0.15)' : 'rgba(0, 255, 148, 0.15)',
                  color: viewMode === 'executive' ? 'var(--accent-cyan)' : '#00ff94',
                }}>
                  {viewMode}
                </span>
              </div>
              <h1 style={{ fontSize: isFullscreen ? '2.5rem' : '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                {slide.title}
              </h1>
              <p style={{ color: 'var(--accent-cyan)', fontSize: isFullscreen ? '1.2rem' : '1rem' }}>
                {slide.subtitle}
              </p>
            </div>

            {/* Regulatory compliance slide */}
            {slide._isRegulatory && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '2rem' }}>
                  <div style={{ background: 'rgba(0, 180, 255, 0.06)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
                    <div style={{ fontSize: isFullscreen ? '2rem' : '1.5rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{slide._regulations.filter(r => r.compliant).length}/{slide._regulations.length}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>Frameworks Aligned</div>
                  </div>
                  <div style={{ background: 'rgba(0, 255, 148, 0.06)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
                    <div style={{ fontSize: isFullscreen ? '2rem' : '1.5rem', fontWeight: 700, color: '#00ff94' }}>{slide._bankQms}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>Bank QMS</div>
                  </div>
                  <div style={{ background: 'rgba(239, 68, 68, 0.06)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
                    <div style={{ fontSize: isFullscreen ? '2rem' : '1.5rem', fontWeight: 700, color: '#ef4444' }}>{slide._regulations.filter(r => !r.compliant).length}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>Gaps Identified</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {slide._regulations.map((reg) => (
                    <div key={reg.code} style={{
                      display: 'flex', alignItems: 'center', gap: '0.75rem',
                      padding: '0.75rem 1rem', borderRadius: '8px',
                      background: reg.compliant ? 'rgba(0, 255, 148, 0.04)' : 'rgba(239, 68, 68, 0.06)',
                      border: `1px solid ${reg.compliant ? 'rgba(0, 255, 148, 0.15)' : 'rgba(239, 68, 68, 0.2)'}`,
                    }}>
                      {reg.compliant
                        ? <CheckCircle2 size={16} color="#00ff94" />
                        : <XCircle size={16} color="#ef4444" />}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: isFullscreen ? '1rem' : '0.85rem' }}>{reg.name}</span>
                          <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}>{reg.code}</span>
                        </div>
                        {viewMode === 'technical' && (
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.15rem' }}>{reg.desc}</div>
                        )}
                      </div>
                      <span style={{
                        padding: '2px 8px', borderRadius: '10px', fontSize: '0.7rem', fontWeight: 600,
                        color: reg.compliant ? '#00ff94' : '#ef4444',
                        background: reg.compliant ? 'rgba(0, 255, 148, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                      }}>
                        {reg.compliant ? 'ALIGNED' : 'GAP'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Standard slide content — Metrics */}
            {!slide._isRegulatory && slide.metrics && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(Object.keys(slide.metrics).length, 4)}, 1fr)`, gap: '1rem', marginBottom: '2rem' }}>
                {Object.entries(slide.metrics).map(([key, value]) => (
                  <div key={key} style={{ background: 'rgba(0, 180, 255, 0.06)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
                    <div style={{ fontSize: isFullscreen ? '2rem' : '1.5rem', fontWeight: 700, color: typeof value === 'number' && value < 50 ? '#ef4444' : value === 'OPEN' ? '#ef4444' : '#00ff94' }}>
                      {typeof value === 'number' ? value : String(value)}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem', textTransform: 'capitalize' }}>
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Talking Points */}
            {!slide._isRegulatory && slide.talkingPoints && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {slide.talkingPoints.map((point, i) => (
                  <div key={i} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--accent-cyan)', fontSize: '1rem', flexShrink: 0 }}>▸</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: isFullscreen ? '1.15rem' : '0.95rem', lineHeight: 1.6 }}>{point}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Technical-only: additional raw data hints */}
            {!slide._isRegulatory && viewMode === 'technical' && slide.technicalDetails && (
              <div style={{
                marginTop: '1.5rem', padding: '1rem',
                background: 'rgba(0, 255, 148, 0.05)', border: '1px solid rgba(0, 255, 148, 0.15)',
                borderRadius: '8px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)',
              }}>
                <div style={{ fontWeight: 600, color: '#00ff94', marginBottom: '0.5rem', fontSize: '0.75rem' }}>TECHNICAL DETAIL</div>
                {typeof slide.technicalDetails === 'string' ? slide.technicalDetails : JSON.stringify(slide.technicalDetails, null, 2)}
              </div>
            )}

            {/* Critical Vendors List (Slide 3) */}
            {!slide._isRegulatory && slide.criticalVendors?.length > 0 && (
              <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Critical Vendors:</div>
                {slide.criticalVendors.map((v, i) => (
                  <div key={i} style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '0.25rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AlertTriangle size={13} color="#f59e0b" /> {v.name} — QMS: {v.qms}, Role: {v.role}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem' }}>
        <button onClick={() => setCurrentSlide(s => Math.max(s - 1, 0))} disabled={currentSlide === 0}
          style={{ padding: '0.75rem 1.5rem', background: currentSlide === 0 ? 'var(--bg-surface)' : 'rgba(0, 180, 255, 0.1)', border: '1px solid var(--border-color)', borderRadius: '8px', color: currentSlide === 0 ? 'var(--text-muted)' : 'var(--accent-cyan)', cursor: currentSlide === 0 ? 'default' : 'pointer', fontSize: '0.9rem' }}>
          ← Previous
        </button>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {slides.map((_, i) => (
            <button key={i} onClick={() => setCurrentSlide(i)}
              style={{ width: '10px', height: '10px', borderRadius: '50%', border: 'none', cursor: 'pointer', background: i === currentSlide ? 'var(--accent-cyan)' : 'var(--border-color)' }} />
          ))}
        </div>

        <button onClick={() => setCurrentSlide(s => Math.min(s + 1, slides.length - 1))} disabled={currentSlide === slides.length - 1}
          style={{ padding: '0.75rem 1.5rem', background: currentSlide === slides.length - 1 ? 'var(--bg-surface)' : 'rgba(0, 180, 255, 0.1)', border: '1px solid var(--border-color)', borderRadius: '8px', color: currentSlide === slides.length - 1 ? 'var(--text-muted)' : 'var(--accent-cyan)', cursor: currentSlide === slides.length - 1 ? 'default' : 'pointer', fontSize: '0.9rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>Next <ArrowRight size={13} /></span>
        </button>
      </div>

      {isFullscreen && (
        <button onClick={() => setIsFullscreen(false)}
          style={{ position: 'fixed', top: '1rem', right: '1rem', background: 'rgba(255,255,255,0.1)', border: 'none', color: 'var(--text-muted)', borderRadius: '8px', padding: '0.5rem 1rem', cursor: 'pointer', fontSize: '0.85rem' }}>
          ESC to exit
        </button>
      )}
    </div>
  );
}
