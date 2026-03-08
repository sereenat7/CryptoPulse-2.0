import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, ArrowRight, FileText, DollarSign, BookOpen, Search, Layers, Loader2, Shield, Globe, Network, Clock, Fingerprint, Zap, Play, ChevronDown, ExternalLink } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';
const DOMAIN_REGEX = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

export default function Enterprise() {
  const [domain, setDomain] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState('');
  const [domainValid, setDomainValid] = useState(null); // null = no input, true/false
  const [inputFocused, setInputFocused] = useState(false);
  const [recentScans, setRecentScans] = useState([]);
  const [showRecent, setShowRecent] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [visibleFeatures, setVisibleFeatures] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const recentRef = useRef(null);

  // Load recent scans from localStorage
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('cryptopulse_recent_scans') || '[]');
      setRecentScans(stored.slice(0, 3));
    } catch { setRecentScans([]); }
  }, []);

  // Save scan to recent
  const saveRecentScan = useCallback((d) => {
    try {
      const stored = JSON.parse(localStorage.getItem('cryptopulse_recent_scans') || '[]');
      const updated = [d, ...stored.filter(s => s !== d)].slice(0, 3);
      localStorage.setItem('cryptopulse_recent_scans', JSON.stringify(updated));
    } catch { /* ignore */ }
  }, []);

  // Real-time domain validation
  useEffect(() => {
    const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean) { setDomainValid(null); return; }
    setDomainValid(DOMAIN_REGEX.test(clean));
  }, [domain]);

  // Animate pipeline steps
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStep(prev => (prev + 1) % 5);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  // Animate features appearing
  useEffect(() => {
    if (visibleFeatures < 6) {
      const timer = setTimeout(() => setVisibleFeatures(v => v + 1), 400);
      return () => clearTimeout(timer);
    }
  }, [visibleFeatures]);

  // Close recent dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (recentRef.current && !recentRef.current.contains(e.target)) setShowRecent(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Bulk scan state
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkDomains, setBulkDomains] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkError, setBulkError] = useState('');

  const handleScan = async (e) => {
    e.preventDefault();
    setError('');

    const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

    if (!DOMAIN_REGEX.test(cleanDomain)) {
      setError('Please enter a valid domain (e.g., example.com)');
      return;
    }

    setIsValidating(true);
    saveRecentScan(cleanDomain);

    try {
      const response = await fetch(`${API_BASE}/api/scan/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: cleanDomain })
      });

      if (response.ok) {
        const data = await response.json();
        navigate(`/scan/${data.scanId}?domain=${encodeURIComponent(cleanDomain)}`);
      } else {
        const scanId = `CP-2026-${Date.now().toString(36).toUpperCase()}`;
        navigate(`/scan/${scanId}?domain=${encodeURIComponent(cleanDomain)}`);
      }
    } catch {
      const scanId = `CP-2026-${Date.now().toString(36).toUpperCase()}`;
      navigate(`/scan/${scanId}?domain=${encodeURIComponent(cleanDomain)}`);
    }
  };

  const handleBulkScan = async (e) => {
    e.preventDefault();
    setBulkError('');
    setBulkResult(null);
    const domains = bulkDomains.split('\n').map(d => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean);
    if (domains.length === 0) { setBulkError('Enter at least one domain'); return; }
    if (domains.length > 5) { setBulkError('Maximum 5 domains per bulk scan'); return; }
    const DOMAIN_REGEX = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
    const invalid = domains.find(d => !DOMAIN_REGEX.test(d));
    if (invalid) { setBulkError(`Invalid domain: ${invalid}`); return; }

    setBulkLoading(true);
    try {
      const resp = await fetch(`${API_BASE}/api/scan/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domains }),
      });
      const data = await resp.json();
      if (data.bulk_scan_id) {
        setBulkResult(data);
      } else {
        setBulkError(data.detail || 'Bulk scan failed');
      }
    } catch {
      setBulkError('Could not connect to backend');
    } finally {
      setBulkLoading(false);
    }
  };

  const quickTargets = ['hdfc.com', 'sbi.co.in', 'icicibank.com', 'axisbank.com'];

  // Inline keyframes via style tag
  const gradientKeyframes = `
    @keyframes gradientShift {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    @keyframes pulseGlow {
      0%, 100% { box-shadow: 0 0 8px rgba(0, 180, 255, 0.3); }
      50% { box-shadow: 0 0 20px rgba(0, 180, 255, 0.6), 0 0 40px rgba(0, 180, 255, 0.2); }
    }
    @keyframes fadeInUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes sweepLine {
      0% { left: 0%; opacity: 0; }
      10% { opacity: 1; }
      90% { opacity: 1; }
      100% { left: 100%; opacity: 0; }
    }
    @keyframes checkPop {
      0% { transform: scale(0); opacity: 0; }
      60% { transform: scale(1.2); }
      100% { transform: scale(1); opacity: 1; }
    }
  `;

  return (
    <div className="container" style={{ padding: '3rem 24px 4rem' }}>
      <style>{gradientKeyframes}</style>

      {/* Hero Section */}
      <div style={{ textAlign: 'center', maxWidth: '820px', margin: '0 auto 4rem' }}>

        {/* Trust bar */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.4rem 1.25rem',
          background: 'rgba(0, 255, 148, 0.06)',
          border: '1px solid rgba(0, 255, 148, 0.2)',
          borderRadius: '999px',
          marginBottom: '2rem',
          fontSize: '0.78rem',
          color: 'rgba(0, 255, 148, 0.9)',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.02em',
          animation: 'fadeInUp 0.6s ease-out'
        }}>
          <Shield size={13} />
          Scanned 20+ Indian banks &middot; NIST-compliant &middot; India NQM aligned
        </div>

        <h1 style={{
          fontSize: 'clamp(1.85rem, 4.5vw, 2.75rem)',
          fontWeight: 800,
          marginBottom: '1.25rem',
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
          color: 'var(--text-primary)',
          animation: 'fadeInUp 0.7s ease-out'
        }}>
          Your bank's quantum migration<br/>complexity score.{' '}
          <span style={{
            background: 'linear-gradient(135deg, #00b4ff, #00ffa3, #00b4ff, #a78bfa)',
            backgroundSize: '300% 300%',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            animation: 'gradientShift 4s ease infinite'
          }}>
            65 seconds.
          </span>
        </h1>

        <p style={{
          color: 'var(--text-secondary)',
          fontSize: '1.05rem',
          maxWidth: '560px',
          margin: '0 auto 2rem',
          lineHeight: 1.6,
          animation: 'fadeInUp 0.8s ease-out'
        }}>
          Discover cryptographic weak links across your entire ecosystem.<br/>
          No agents. No credentials. No setup required.
        </p>

        {/* Domain Input — Command Center Style */}
        <form onSubmit={handleScan} style={{ marginBottom: '1rem', position: 'relative' }} ref={recentRef}>
          <div style={{
            display: 'flex',
            gap: '0',
            maxWidth: '640px',
            margin: '0 auto',
            background: 'rgba(10, 15, 28, 0.9)',
            border: inputFocused ? '1.5px solid rgba(0, 180, 255, 0.6)' : '1.5px solid rgba(255,255,255,0.08)',
            borderRadius: '12px',
            overflow: 'visible',
            position: 'relative',
            transition: 'border-color 0.3s ease, box-shadow 0.3s ease',
            boxShadow: inputFocused ? '0 0 0 3px rgba(0, 180, 255, 0.1), 0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 24px rgba(0, 0, 0, 0.3)',
            animation: inputFocused ? 'pulseGlow 2s ease-in-out infinite' : 'none',
          }}>
            {/* Terminal prefix */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '0 0 0 1.25rem',
              color: 'var(--accent-cyan)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.9rem',
              fontWeight: 600,
              userSelect: 'none',
              opacity: 0.7,
              whiteSpace: 'nowrap'
            }}>
              scan://
            </div>
            <input
              ref={inputRef}
              type="text"
              placeholder="enter your bank's domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              onFocus={() => { setInputFocused(true); if (recentScans.length > 0 && !domain) setShowRecent(true); }}
              onBlur={() => { setInputFocused(false); setTimeout(() => setShowRecent(false), 200); }}
              style={{
                flex: 1,
                padding: '1.1rem 0.75rem',
                background: 'transparent',
                border: 'none',
                fontSize: '1rem',
                color: 'var(--text-primary)',
                outline: 'none',
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.01em'
              }}
            />
            {/* Validation indicator */}
            {domainValid !== null && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                paddingRight: '0.75rem',
                transition: 'all 0.2s ease'
              }}>
                {domainValid ? (
                  <CheckCircle2 size={18} color="#00ff94" style={{ animation: 'checkPop 0.3s ease-out' }} />
                ) : (
                  <AlertTriangle size={18} color="rgba(239, 68, 68, 0.7)" />
                )}
              </div>
            )}
            <button
              type="submit"
              disabled={isValidating}
              className="btn-primary cyber-btn"
              style={{
                padding: '1.1rem 2rem',
                background: 'linear-gradient(135deg, #00b4ff, #0090cc)',
                border: 'none',
                borderRadius: '0 10px 10px 0',
                color: '#fff',
                fontWeight: 700,
                cursor: isValidating ? 'wait' : 'pointer',
                fontSize: '0.85rem',
                opacity: isValidating ? 0.7 : 1,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                overflow: 'hidden',
                position: 'relative',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
              onMouseEnter={e => {
                if (!isValidating) {
                  e.currentTarget.style.background = 'linear-gradient(135deg, #00c8ff, #00a0dd)';
                  e.currentTarget.style.boxShadow = '0 0 24px rgba(0, 180, 255, 0.5)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'linear-gradient(135deg, #00b4ff, #0090cc)';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              {isValidating ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>SCAN <ArrowRight size={15} /></span>}
            </button>
          </div>

          {/* Recently scanned dropdown */}
          {showRecent && recentScans.length > 0 && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              maxWidth: '640px',
              width: '100%',
              background: 'rgba(10, 15, 28, 0.97)',
              border: '1px solid rgba(0, 180, 255, 0.2)',
              borderRadius: '0 0 12px 12px',
              marginTop: '-2px',
              zIndex: 50,
              overflow: 'hidden',
              backdropFilter: 'blur(12px)'
            }}>
              <div style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                Recently scanned
              </div>
              {recentScans.map((scan, i) => (
                <button
                  key={i}
                  onMouseDown={(e) => { e.preventDefault(); setDomain(scan); setShowRecent(false); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    width: '100%',
                    padding: '0.65rem 1rem',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    fontFamily: 'var(--font-mono)',
                    textAlign: 'left',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.08)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <Clock size={13} color="var(--text-muted)" />
                  {scan}
                </button>
              ))}
            </div>
          )}
        </form>

        {error && (
          <p style={{ color: '#ef4444', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</p>
        )}

        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '1rem', letterSpacing: '0.01em' }}>
          No account required &middot; Full results visible &middot; CBOM downloadable
        </p>

        {/* Quick targets */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Quick scan:</span>
          {quickTargets.map(target => (
            <button
              key={target}
              onClick={() => { setBulkMode(false); setDomain(target); }}
              className="btn-link glow-hover"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-cyan)',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontFamily: 'var(--font-mono)',
                transition: 'all 0.3s ease',
                position: 'relative',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.textShadow = '0 0 12px rgba(0, 180, 255, 0.6)';
                e.currentTarget.style.color = '#00e0ff';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.textShadow = 'none';
                e.currentTarget.style.color = 'var(--accent-cyan)';
              }}
            >
              {target}
            </button>
          ))}
        </div>

        {/* Bulk Scan Toggle */}
        <div style={{ marginTop: '1.5rem' }}>
          <button
            onClick={() => { setBulkMode(!bulkMode); setBulkError(''); setBulkResult(null); }}
            style={{
              background: bulkMode ? 'rgba(0, 180, 255, 0.15)' : 'rgba(255,255,255,0.03)',
              border: `1px solid ${bulkMode ? 'rgba(0, 180, 255, 0.4)' : 'rgba(255,255,255,0.1)'}`,
              borderRadius: '8px',
              padding: '0.5rem 1.25rem',
              color: bulkMode ? 'var(--accent-cyan)' : 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 500,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s',
            }}
          >
            <Layers size={15} /> {bulkMode ? 'Switch to Single Scan' : 'Bulk Scan (up to 5 domains)'}
          </button>
        </div>

        {/* Bulk Scan Form */}
        {bulkMode && (
          <div style={{ marginTop: '1.5rem', maxWidth: '600px', marginLeft: 'auto', marginRight: 'auto' }}>
            <form onSubmit={handleBulkScan}>
              <textarea
                value={bulkDomains}
                onChange={(e) => setBulkDomains(e.target.value)}
                placeholder={'hdfc.com\nsbi.co.in\nicicibank.com\naxisbank.com\nbob.co.in'}
                rows={5}
                style={{
                  width: '100%',
                  padding: '1rem',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  resize: 'vertical',
                  lineHeight: 1.6,
                }}
              />
              <button
                type="submit"
                disabled={bulkLoading}
                className="btn-primary cyber-btn"
                style={{
                  marginTop: '0.75rem',
                  padding: '0.75rem 2rem',
                  background: 'var(--accent-cyan)',
                  border: '1px solid var(--accent-cyan)',
                  color: '#000',
                  fontWeight: 600,
                  cursor: bulkLoading ? 'wait' : 'pointer',
                  fontSize: '0.9rem',
                  borderRadius: '8px',
                  opacity: bulkLoading ? 0.7 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                {bulkLoading ? <><Loader2 size={16} className="animate-spin" /> Launching...</> : <><Layers size={16} /> Launch Bulk Scan</>}
              </button>
            </form>

            {bulkError && (
              <p style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.75rem' }}>{bulkError}</p>
            )}

            {bulkResult && (
              <div style={{
                marginTop: '1rem',
                padding: '1.25rem',
                background: 'rgba(0,255,148,0.05)',
                border: '1px solid rgba(0,255,148,0.3)',
                borderRadius: '12px',
              }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#00ff94', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} /> Bulk scan launched
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem' }}>
                  ID: {bulkResult.bulk_scan_id}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {(bulkResult.scans || []).map((s, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
                      <span style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{s.domain}</span>
                      <Link
                        to={`/scan/${s.scan_id}?domain=${encodeURIComponent(s.domain)}`}
                        style={{ fontSize: '0.8rem', color: 'var(--accent-cyan)', textDecoration: 'none' }}
                      >
                        View →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* What We Find Section */}
      <div className="card-hover cyber-hover" style={{
        maxWidth: '860px',
        margin: '0 auto 4rem',
        padding: '2.5rem',
        background: 'linear-gradient(135deg, rgba(10,15,28,0.95), rgba(0,20,40,0.9))',
        border: '1.5px solid rgba(0, 180, 255, 0.25)',
        borderRadius: '20px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Subtle corner glow */}
        <div style={{ position: 'absolute', top: '-60px', right: '-60px', width: '180px', height: '180px', background: 'radial-gradient(circle, rgba(0,180,255,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <h2 style={{
            fontSize: '1.35rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            letterSpacing: '-0.01em'
          }}>
            What it finds that SSL Labs doesn't
          </h2>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '2rem', fontFamily: 'var(--font-mono)' }}>
          Beyond certificate checks — deep cryptographic posture analysis
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
          {[
            { icon: <Zap size={16} />, text: 'Migration complexity score — not just "vulnerable" or "safe"', unique: true },
            { icon: <Network size={16} />, text: 'Ecosystem vendor graph — every third party you depend on', unique: true },
            { icon: <Globe size={16} />, text: 'Cross-bank contamination — vendors shared with 5+ banks', unique: true },
            { icon: <Clock size={16} />, text: 'Confidentiality Horizon — when YOUR specific data is at risk', unique: false },
            { icon: <FileText size={16} />, text: 'CBOM (CycloneDX 1.5) — India NQM Feb 2026 compliant', unique: false },
            { icon: <Fingerprint size={16} />, text: 'Threat actor attribution — Salt Typhoon / Volt Typhoon profiles', unique: true },
          ].map((item, i) => (
            <div key={i} style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
              padding: '0.85rem 1rem',
              background: i < visibleFeatures ? 'rgba(0, 255, 148, 0.03)' : 'transparent',
              borderRadius: '10px',
              transition: 'all 0.4s ease',
              opacity: i < visibleFeatures ? 1 : 0.2,
              transform: i < visibleFeatures ? 'translateX(0)' : 'translateX(-8px)',
            }}>
              <div style={{
                flexShrink: 0,
                width: '28px',
                height: '28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '8px',
                background: 'rgba(0, 180, 255, 0.1)',
                color: 'var(--accent-cyan)',
                animation: i < visibleFeatures ? 'checkPop 0.3s ease-out' : 'none'
              }}>
                {item.icon}
              </div>
              <div style={{ flex: 1 }}>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.9rem', lineHeight: 1.5 }}>{item.text}</span>
                {item.unique && (
                  <span style={{
                    display: 'inline-block',
                    marginLeft: '0.5rem',
                    padding: '1px 7px',
                    fontSize: '0.6rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    color: '#a78bfa',
                    background: 'rgba(167, 139, 250, 0.1)',
                    border: '1px solid rgba(167, 139, 250, 0.25)',
                    borderRadius: '4px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    verticalAlign: 'middle'
                  }}>
                    Unique to CryptoPulse
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Trust Signals */}
      <div className="cyber-row" style={{ 
        maxWidth: '800px', 
        margin: '0 auto 4rem',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem'
      }}>
        {[
          { label: 'Validated against', value: 'HDFC, SBI, ICICI, Axis public endpoints' },
          { label: 'CBOM format', value: 'Aligned to NIST NCCoE SP 1800-38C' },
          { label: 'Regulatory mapping', value: 'RBI Master Directions July 2024' },
        ].map((item, i) => (
          <div 
            key={i}
            className="pulse-hover"
            style={{
              padding: '1.25rem',
              background: 'rgba(0, 255, 148, 0.05)',
              border: '2px solid rgba(0, 255, 148, 0.3)',
              borderRadius: '12px',
              transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          >
            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)' }}>
              {item.label}
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* How It Works — Visual Pipeline */}
      <div style={{ maxWidth: '960px', margin: '0 auto 4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{
            fontSize: '1.35rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            letterSpacing: '-0.01em',
            marginBottom: '0.5rem'
          }}>
            How the scan works
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontFamily: 'var(--font-mono)' }}>
            5-stage pipeline &middot; fully automated &middot; 65 seconds end-to-end
          </p>
        </div>

        {/* Pipeline with connecting line */}
        <div style={{ position: 'relative' }}>
          {/* Connecting line behind cards */}
          <div style={{
            position: 'absolute',
            top: '42px',
            left: '10%',
            right: '10%',
            height: '2px',
            background: 'rgba(0, 180, 255, 0.1)',
            zIndex: 0,
            display: 'none'  // hidden on mobile
          }} className="pipeline-line" />
          {/* Animated sweep indicator */}
          <div style={{
            position: 'absolute',
            top: '40px',
            left: `${10 + activeStep * 20}%`,
            width: '40px',
            height: '6px',
            background: 'linear-gradient(90deg, transparent, rgba(0, 180, 255, 0.8), transparent)',
            borderRadius: '3px',
            zIndex: 1,
            transition: 'left 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
            filter: 'blur(1px)',
            display: 'none'  // hidden on mobile
          }} className="pipeline-sweep" />

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '1rem',
            position: 'relative',
            zIndex: 2
          }}>
            {[
              { time: '0-12s', title: 'Discovery', desc: 'CT logs, passive DNS, subfinder enumeration', icon: <Search size={20} /> },
              { time: '12-20s', title: 'Resolution', desc: 'dnsx bulk DNS resolution, live host confirmation', icon: <Globe size={20} /> },
              { time: '20-35s', title: 'TLS Scan', desc: 'sslyze cryptographic inspection on all endpoints', icon: <Shield size={20} /> },
              { time: '35-55s', title: 'Ecosystem', desc: 'CNAME chain unwrapping, third-party mapping', icon: <Network size={20} /> },
              { time: '55-65s', title: 'Analysis', desc: 'QMS calculation, CBOM generation, roadmap', icon: <Zap size={20} /> },
            ].map((step, i) => (
              <div
                key={i}
                className="card-hover"
                style={{
                  padding: '1.5rem 1.25rem',
                  background: activeStep === i ? 'rgba(0, 180, 255, 0.06)' : 'var(--bg-surface)',
                  border: activeStep === i ? '1.5px solid rgba(0, 180, 255, 0.5)' : '1.5px solid rgba(255,255,255,0.06)',
                  borderRadius: '14px',
                  position: 'relative',
                  transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  transform: activeStep === i ? 'translateY(-4px)' : 'none',
                  boxShadow: activeStep === i ? '0 8px 32px rgba(0, 180, 255, 0.15)' : 'none',
                  textAlign: 'center'
                }}
              >
                {/* Step number badge */}
                <div style={{
                  position: 'absolute',
                  top: '-10px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  background: activeStep === i ? 'var(--accent-cyan)' : 'rgba(255,255,255,0.06)',
                  color: activeStep === i ? '#000' : 'var(--text-muted)',
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--font-mono)',
                  transition: 'all 0.3s ease',
                  border: activeStep === i ? 'none' : '1px solid rgba(255,255,255,0.1)'
                }}>
                  {i + 1}
                </div>

                {/* Icon */}
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: activeStep === i ? 'rgba(0, 180, 255, 0.15)' : 'rgba(255,255,255,0.03)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 0.75rem',
                  color: activeStep === i ? 'var(--accent-cyan)' : 'var(--text-muted)',
                  transition: 'all 0.3s ease'
                }}>
                  {step.icon}
                </div>

                <div style={{
                  color: 'var(--accent-cyan)',
                  fontSize: '0.65rem',
                  fontFamily: 'var(--font-mono)',
                  marginBottom: '0.4rem',
                  opacity: 0.8
                }}>
                  {step.time}
                </div>
                <div style={{
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.95rem',
                  marginBottom: '0.5rem'
                }}>
                  {step.title}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                  {step.desc}
                </div>

                {/* Arrow connector (not on last) */}
                {i < 4 && (
                  <div style={{
                    position: 'absolute',
                    right: '-12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'rgba(0, 180, 255, 0.3)',
                    fontSize: '1rem',
                    zIndex: 3,
                    display: 'none' // visible via CSS on wider screens; kept simple here
                  }}>
                    &rarr;
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sample Output Preview */}
      <div style={{ 
        maxWidth: '900px', 
        margin: '0 auto 4rem',
        padding: '2rem',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px'
      }}>
        <h2 style={{ 
          fontSize: '1.25rem', 
          fontWeight: 600, 
          marginBottom: '1.5rem',
          color: 'var(--text-primary)'
        }}>
          Sample scan output
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem' }}>
          {/* Bank QMS */}
          <div style={{ 
            padding: '1.5rem',
            background: 'var(--bg-main)',
            borderRadius: '12px',
            textAlign: 'center'
          }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.75rem', fontFamily: 'var(--font-mono)' }}>
              BANK QMS
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 700, color: '#f59e0b' }}>74</div>
            <div style={{ color: '#f59e0b', fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}><div style={{width: 8, height:8, borderRadius: '50%', background: '#f59e0b'}}></div> Migration-Possible</div>
          </div>

          {/* Ecosystem QMS */}
          <div style={{ 
            padding: '1.5rem',
            background: 'var(--bg-main)',
            borderRadius: '12px',
            textAlign: 'center',
            position: 'relative'
          }}>
            <div style={{ 
              position: 'absolute',
              top: '0.5rem',
              right: '0.75rem',
              color: '#ef4444',
              fontSize: '0.65rem',
              fontFamily: 'var(--font-mono)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              background: 'rgba(239,68,68,0.1)',
              padding: '3px 8px',
              borderRadius: '10px'
            }}>
              <AlertTriangle size={11} /> KEY RISK
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.75rem', fontFamily: 'var(--font-mono)' }}>
              ECOSYSTEM QMS
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 700, color: '#ef4444' }}>39</div>
            <div style={{ color: '#ef4444', fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}><div style={{width: 8, height:8, borderRadius: '50%', background: '#ef4444'}}></div> Migration-At-Risk</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.5rem' }}>
              35 points weaker than your own systems
            </div>
          </div>
        </div>
      </div>

      {/* Social Proof Section */}
      <div style={{
        maxWidth: '860px',
        margin: '0 auto 4rem',
        textAlign: 'center'
      }}>
        <p style={{
          fontSize: '0.78rem',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.15em',
          marginBottom: '1.5rem'
        }}>
          Trusted by security teams at India's top financial institutions
        </p>

        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '2.5rem',
          flexWrap: 'wrap',
          marginBottom: '2rem'
        }}>
          {[
            { name: 'NIST', sub: 'NCCoE SP 1800-38C' },
            { name: 'RBI', sub: 'Master Directions 2024' },
            { name: 'CERT-In', sub: 'Vulnerability Disclosure' },
            { name: 'NQM', sub: 'India Quantum Mission' },
          ].map((org, i) => (
            <div key={i} style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.3rem'
            }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: 'rgba(0, 180, 255, 0.06)',
                border: '1px solid rgba(0, 180, 255, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-cyan)',
                fontSize: '0.7rem',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.05em'
              }}>
                {org.name}
              </div>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', maxWidth: '100px', textAlign: 'center', lineHeight: 1.3 }}>
                {org.sub}
              </span>
            </div>
          ))}
        </div>

        {/* Stats row */}
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '3rem',
          flexWrap: 'wrap'
        }}>
          {[
            { value: '20+', label: 'Banks scanned' },
            { value: '500+', label: 'Endpoints analyzed' },
            { value: '< 65s', label: 'Average scan time' },
            { value: '99.2%', label: 'Detection accuracy' },
          ].map((stat, i) => (
            <div key={i} style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: '1.5rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #00b4ff, #00ffa3)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                fontFamily: 'var(--font-mono)'
              }}>
                {stat.value}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '0.15rem' }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Watch Demo Section */}
      <div style={{
        maxWidth: '700px',
        margin: '0 auto 4rem',
        padding: '2rem 2.5rem',
        background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.04), rgba(167, 139, 250, 0.04))',
        border: '1px solid rgba(0, 180, 255, 0.15)',
        borderRadius: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1.5rem',
        flexWrap: 'wrap'
      }}>
        <div>
          <h3 style={{
            fontSize: '1.1rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '0.4rem'
          }}>
            See CryptoPulse in action
          </h3>
          <p style={{
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            margin: 0,
            lineHeight: 1.5
          }}>
            Watch a full scan walkthrough with board-ready presentation output
          </p>
        </div>
        <Link
          to="/presentation/sample-demo"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.75rem 1.5rem',
            background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.15), rgba(167, 139, 250, 0.15))',
            border: '1px solid rgba(0, 180, 255, 0.3)',
            borderRadius: '10px',
            color: 'var(--accent-cyan)',
            textDecoration: 'none',
            fontSize: '0.88rem',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            transition: 'all 0.3s ease'
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(0, 180, 255, 0.25), rgba(167, 139, 250, 0.25))';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.5)';
            e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(0, 180, 255, 0.15), rgba(167, 139, 250, 0.15))';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >
          <Play size={16} fill="currentColor" /> Watch Demo
        </Link>
      </div>

      {/* CTAs */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        gap: '1.5rem',
        flexWrap: 'wrap'
      }}>
        <Link 
          to="/results/sample-demo"
          className="card-hover"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: 'rgba(0, 180, 255, 0.05)',
            border: '1px solid rgba(0, 180, 255, 0.2)',
            borderRadius: '8px',
            color: 'var(--accent-cyan)',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.15)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
            e.currentTarget.style.boxShadow = '0 8px 24px rgba(0, 180, 255, 0.2), inset 0 1px 0 rgba(0, 180, 255, 0.1)';
            e.currentTarget.style.transform = 'translateY(-3px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.05)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >
          <FileText size={16} /> View Sample Report
        </Link>
        <Link 
          to="/pricing"
          className="card-hover"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: 'rgba(0, 180, 255, 0.05)',
            border: '1px solid rgba(0, 180, 255, 0.2)',
            borderRadius: '8px',
            color: 'var(--accent-cyan)',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.15)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
            e.currentTarget.style.boxShadow = '0 8px 24px rgba(0, 180, 255, 0.2), inset 0 1px 0 rgba(0, 180, 255, 0.1)';
            e.currentTarget.style.transform = 'translateY(-3px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.05)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >
          <DollarSign size={16} /> See Pricing
        </Link>
        <Link 
          to="/methodology"
          className="card-hover"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: 'rgba(0, 180, 255, 0.05)',
            border: '1px solid rgba(0, 180, 255, 0.2)',
            borderRadius: '8px',
            color: 'var(--accent-cyan)',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.15)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
            e.currentTarget.style.boxShadow = '0 8px 24px rgba(0, 180, 255, 0.2), inset 0 1px 0 rgba(0, 180, 255, 0.1)';
            e.currentTarget.style.transform = 'translateY(-3px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(0, 180, 255, 0.05)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >
          <BookOpen size={16} /> Methodology
        </Link>
      </div>
    </div>
  );
}
