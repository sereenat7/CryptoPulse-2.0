import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Maximize, AlertTriangle } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function Presentation() {
  const { scanId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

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

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setCurrentSlide(s => Math.min(s + 1, (data?.slides?.length || 1) - 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlide(s => Math.max(s - 1, 0));
      } else if (e.key === 'Escape') {
        setIsFullscreen(false);
      } else if (e.key === 'f' || e.key === 'F') {
        setIsFullscreen(f => !f);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [data]);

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

  const slides = data.slides || [];
  const slide = slides[currentSlide];

  const containerStyle = isFullscreen
    ? { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, background: '#0a0e17', padding: '2rem', display: 'flex', flexDirection: 'column' }
    : { padding: '2rem 24px 4rem', maxWidth: '1000px', margin: '0 auto' };

  return (
    <div style={containerStyle}>
      {!isFullscreen && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ArrowLeft size={14} /> Back to results
          </Link>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Press F for fullscreen · Arrow keys to navigate</span>
            <button onClick={() => setIsFullscreen(true)} style={{ padding: '0.5rem 1rem', background: 'rgba(0, 180, 255, 0.1)', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '6px', color: 'var(--accent-cyan)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Maximize size={14} /> Present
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
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)' }}>
                Slide {slide.slideNumber} of {slides.length} — CryptoPulse Board Report
              </div>
              <h1 style={{ fontSize: isFullscreen ? '2.5rem' : '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                {slide.title}
              </h1>
              <p style={{ color: 'var(--accent-cyan)', fontSize: isFullscreen ? '1.2rem' : '1rem' }}>
                {slide.subtitle}
              </p>
            </div>

            {/* Metrics */}
            {slide.metrics && (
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
            {slide.talkingPoints && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {slide.talkingPoints.map((point, i) => (
                  <div key={i} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--accent-cyan)', fontSize: '1rem', flexShrink: 0 }}>▸</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: isFullscreen ? '1.15rem' : '0.95rem', lineHeight: 1.6 }}>{point}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Critical Vendors List (Slide 3) */}
            {slide.criticalVendors?.length > 0 && (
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
