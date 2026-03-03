import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, ArrowRight, FileText, DollarSign, BookOpen, Search, Layers, Loader2 } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function Enterprise() {
  const [domain, setDomain] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Bulk scan state
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkDomains, setBulkDomains] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkError, setBulkError] = useState('');

  const handleScan = async (e) => {
    e.preventDefault();
    setError('');
    
    // Basic domain validation — supports multi-level TLDs like co.in, com.au, org.uk
    const domainRegex = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
    const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    
    if (!domainRegex.test(cleanDomain)) {
      setError('Please enter a valid domain (e.g., example.com)');
      return;
    }

    setIsValidating(true);
    
    try {
      // Call backend to start the scan
      const response = await fetch(`${API_BASE}/api/scan/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: cleanDomain })
      });
      
      if (response.ok) {
        const data = await response.json();
        navigate(`/scan/${data.scanId}?domain=${encodeURIComponent(cleanDomain)}`);
      } else {
        // Fallback if backend is unavailable
        const scanId = `CP-2026-${Date.now().toString(36).toUpperCase()}`;
        navigate(`/scan/${scanId}?domain=${encodeURIComponent(cleanDomain)}`);
      }
    } catch (_err) {
      // Fallback if backend is unavailable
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
    const domainRegex = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
    const invalid = domains.find(d => !domainRegex.test(d));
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

  return (
    <div className="container" style={{ padding: '3rem 24px 4rem' }}>
      
      {/* Hero Section */}
      <div style={{ textAlign: 'center', maxWidth: '780px', margin: '0 auto 4rem' }}>
        <h1 style={{ 
          fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', 
          fontWeight: 700, 
          marginBottom: '1.5rem', 
          lineHeight: 1.2,
          color: 'var(--text-primary)'
        }}>
          Your bank's quantum migration complexity score.<br/>
          Your ecosystem's cryptographic weak links.<br/>
          <span style={{ color: 'var(--accent-cyan)' }}>65 seconds. No setup required.</span>
        </h1>

        {/* Domain Input */}
        <form onSubmit={handleScan} style={{ marginBottom: '1rem' }}>
          <div style={{ 
            display: 'flex', 
            gap: '0', 
            maxWidth: '600px', 
            margin: '0 auto',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            overflow: 'hidden'
          }}>
            <input
              type="text"
              placeholder="Enter your bank's domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              style={{
                flex: 1,
                padding: '1rem 1.5rem',
                background: 'transparent',
                border: 'none',
                fontSize: '1rem',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              disabled={isValidating}
              className="btn-primary cyber-btn"
              style={{
                padding: '1rem 2rem',
                background: 'var(--accent-cyan)',
                border: '1px solid var(--accent-cyan)',
                color: '#000',
                fontWeight: 600,
                cursor: isValidating ? 'wait' : 'pointer',
                fontSize: '0.95rem',
                opacity: isValidating ? 0.7 : 1,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                overflow: 'hidden',
                position: 'relative',
              }}
              onMouseEnter={e => {
                if (!isValidating) {
                  e.currentTarget.style.background = 'rgba(0, 180, 255, 0.9)';
                  e.currentTarget.style.boxShadow = '0 0 20px rgba(0, 180, 255, 0.4), inset 0 0 10px rgba(0, 180, 255, 0.1)';
                  e.currentTarget.style.transform = 'translateY(-2px) scale(1.02)';
                }
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'var(--accent-cyan)';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              {isValidating ? 'Validating...' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>RUN SCAN <ArrowRight size={16} /></span>}
            </button>
          </div>
        </form>

        {error && (
          <p style={{ color: '#ef4444', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</p>
        )}

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
          No account required for first scan. Full results visible. CBOM downloadable.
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
        maxWidth: '800px', 
        margin: '0 auto 4rem',
        padding: '2rem',
        background: 'var(--bg-surface)',
        border: '2px solid var(--accent-cyan)',
        borderRadius: '16px'
      }}>
        <h2 style={{ 
          fontSize: '1.25rem', 
          fontWeight: 600, 
          marginBottom: '1.5rem',
          color: 'var(--text-primary)'
        }}>
          What it finds that SSL Labs doesn't
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[
            'Migration complexity score — not just "vulnerable" or "safe"',
            'Ecosystem vendor graph — every third party you depend on',
            'Cross-bank contamination — vendors shared with 5+ banks',
            'Confidentiality Horizon — when YOUR specific data is at risk',
            'CBOM (CycloneDX 1.5) — India NQM Feb 2026 compliant',
            'Threat actor attribution — Salt Typhoon / Volt Typhoon profiles',
          ].map((text, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <CheckCircle2 size={18} color="#00ff94" style={{ flexShrink: 0 }} />
              <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>{text}</span>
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

      {/* How It Works */}
      <div style={{ maxWidth: '900px', margin: '0 auto 4rem' }}>
        <h2 style={{ 
          fontSize: '1.25rem', 
          fontWeight: 600, 
          marginBottom: '2rem',
          color: 'var(--text-primary)',
          textAlign: 'center'
        }}>
          How the scan works
        </h2>

        <div style={{ 
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1.5rem'
        }} className="cyber-row">
          {[
            { time: '0-12s', title: 'Discovery', desc: 'CT logs, passive DNS, subfinder enumeration' },
            { time: '12-20s', title: 'Resolution', desc: 'dnsx bulk DNS resolution, live host confirmation' },
            { time: '20-35s', title: 'TLS Scan', desc: 'sslyze cryptographic inspection on all endpoints' },
            { time: '35-55s', title: 'Ecosystem', desc: 'CNAME chain unwrapping, third-party mapping' },
            { time: '55-65s', title: 'Analysis', desc: 'QMS calculation, CBOM generation, roadmap' },
          ].map((step, i) => (
            <div 
              key={i}
              className="card-hover"
              style={{
                padding: '1.25rem',
                background: 'var(--bg-surface)',
                border: '2px solid rgba(0, 180, 255, 0.2)',
                borderRadius: '12px',
                position: 'relative',
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)'
              }}
            >
              <div style={{ 
                color: 'var(--accent-cyan)', 
                fontSize: '0.7rem', 
                fontFamily: 'var(--font-mono)',
                marginBottom: '0.5rem'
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
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', lineHeight: 1.5 }}>
                {step.desc}
              </div>
            </div>
          ))}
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
