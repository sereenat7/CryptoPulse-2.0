import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, ArrowRight, FileText, DollarSign, BookOpen, Search, Layers, Loader2, Shield, Globe, Network, Clock, Fingerprint, Zap, Play, ChevronDown, ExternalLink, Server, Workflow } from 'lucide-react';
import { API_BASE } from '../config';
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

  // Scan module selection
  const [showModules, setShowModules] = useState(false);
  const [selectedModules, setSelectedModules] = useState(['tls', 'vpn', 'api', 'headers', 'dnssec', 'ecosystem']);
  const scanModulesDef = [
    { id: 'tls', label: 'TLS / Cipher Suites', desc: 'Handshakes, key algorithms, certificate chains', required: true },
    { id: 'vpn', label: 'VPN Endpoints', desc: 'IKEv2, SSL-VPN, WireGuard discovery', required: false },
    { id: 'api', label: 'API / JWT / OAuth', desc: 'API endpoints, JWT signing, OAuth configs', required: false },
    { id: 'headers', label: 'HTTP Security Headers', desc: 'HSTS, CSP, CORS, misconfig probes', required: false },
    { id: 'dnssec', label: 'DNSSEC', desc: 'DNS chain-of-trust validation', required: false },
    { id: 'ecosystem', label: 'Vendor Ecosystem', desc: 'CNAME vendor discovery, ecosystem QMS', required: false },
  ];
  const toggleModule = (id) => {
    setSelectedModules(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  // Scan scope selection
  const [scanScope, setScanScope] = useState('external');
  const scanScopeDef = [
    { id: 'external', label: 'External (Public-Facing)', desc: 'Scan all internet-exposed assets — TLS, DNS, HTTP headers, APIs, VPN endpoints visible from outside', icon: Globe, color: '#48ba34' },
    { id: 'internal', label: 'Internal (Supporting Systems)', desc: 'Scan internal systems via CMDB, DNS zones, load balancers, firewalls, PKI, SIEM, Kubernetes connectors', icon: Server, color: '#3b82f6' },
    { id: 'full', label: 'Full (External + Internal)', desc: 'Comprehensive: discover public assets AND trace internal dependencies. Cross-zone risk analysis included', icon: Workflow, color: '#f59e0b' },
  ];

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
      const modulesPayload = selectedModules.length < 6 ? selectedModules : undefined;
      const response = await fetch(`${API_BASE}/api/scan/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: cleanDomain, scan_modules: modulesPayload, scan_scope: scanScope })
      });

      if (response.ok) {
        const data = await response.json();
        const modulesParam = modulesPayload ? `&modules=${modulesPayload.join(',')}` : '';
        const scopeParam = `&scope=${scanScope}`;
        navigate(`/scan/${data.scanId}?domain=${encodeURIComponent(cleanDomain)}${modulesParam}${scopeParam}`);
      } else if (response.status === 429) {
        setError('Rate limit exceeded. Please wait a few minutes before scanning again (max 3 scans per hour).');
        setIsValidating(false);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.detail || `Scan failed (status ${response.status}). Please try again.`);
        setIsValidating(false);
      }
    } catch {
      setError('Could not connect to the backend server. Please ensure it is running.');
      setIsValidating(false);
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
    @keyframes fadeInUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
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
          background: '#48ba34',
          border: '3px solid #000000',
          borderRadius: '999px',
          marginBottom: '2rem',
          fontSize: '0.78rem',
          color: '#111111',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.02em',
          fontWeight: 700,
          boxShadow: '4px 4px 0px #000000',
          animation: 'fadeInUp 0.6s ease-out'
        }}>
          <Shield size={13} />
          Scanned 20+ Indian banks &middot; NIST-compliant &middot; India NQM aligned
        </div>

        <h1 style={{
          fontSize: 'clamp(1.85rem, 4.5vw, 2.75rem)',
          fontWeight: 900,
          marginBottom: '1.25rem',
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
          color: 'var(--text-primary)',
          fontFamily: "'Roboto Slab', serif",
          textTransform: 'uppercase',
          animation: 'fadeInUp 0.7s ease-out'
        }}>
          Your bank's quantum migration<br/>complexity score.{' '}
          <span style={{
            color: '#48ba34',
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
            background: '#FFFFFF',
            border: '3px solid #000000',
            borderRadius: '12px',
            overflow: 'visible',
            position: 'relative',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
            boxShadow: inputFocused ? '3px 3px 0px #000000' : '6px 6px 0px #000000',
            transform: inputFocused ? 'translate(2px, 2px)' : 'none',
          }}>
            {/* Terminal prefix */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '0 0 0 1.25rem',
              color: '#111111',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.9rem',
              fontWeight: 800,
              userSelect: 'none',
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
                color: '#111111',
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
                  <CheckCircle2 size={18} color="#48ba34" style={{ animation: 'checkPop 0.3s ease-out' }} />
                ) : (
                  <AlertTriangle size={18} color="#FF4D4D" />
                )}
              </div>
            )}
            <button
              type="submit"
              disabled={isValidating}
              className="btn-primary cyber-btn"
              style={{
                padding: '1.1rem 2rem',
                background: '#FFD400',
                border: 'none',
                borderLeft: '3px solid #000000',
                borderRadius: '0 9px 9px 0',
                color: '#111111',
                fontWeight: 800,
                cursor: isValidating ? 'wait' : 'pointer',
                fontSize: '0.85rem',
                opacity: isValidating ? 0.7 : 1,
                transition: 'all 0.2s ease',
                overflow: 'hidden',
                position: 'relative',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
              onMouseEnter={e => {
                if (!isValidating) {
                  e.currentTarget.style.background = '#FFE44D';
                }
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = '#FFD400';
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
              background: '#fceecc',
              border: '3px solid #000000',
              borderTop: 'none',
              borderRadius: '0 0 12px 12px',
              marginTop: '-2px',
              zIndex: 50,
              overflow: 'hidden',
              boxShadow: '6px 6px 0px #000000'
            }}>
              <div style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', color: '#333333', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>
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
                    color: '#111111',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    fontFamily: 'var(--font-mono)',
                    textAlign: 'left',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#FFD400'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <Clock size={13} color="var(--text-muted)" />
                  {scan}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Scan Module Selector */}
        <div style={{ maxWidth: '640px', margin: '0 auto 1rem' }}>
          <button
            type="button"
            onClick={() => setShowModules(!showModules)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
              background: 'transparent', border: 'none', color: 'var(--text-secondary)',
              cursor: 'pointer', fontSize: '0.82rem', fontFamily: 'var(--font-mono)',
              padding: '0.4rem 0', fontWeight: 600,
            }}
          >
            <Layers size={14} />
            Customize scan modules
            ({selectedModules.length}/{scanModulesDef.length})
            <ChevronDown size={14} style={{ transition: 'transform 0.2s', transform: showModules ? 'rotate(180deg)' : 'none' }} />
          </button>

          {showModules && (
            <div style={{
              marginTop: '0.5rem',
              background: '#FFFFFF',
              border: '3px solid #000000',
              borderRadius: '12px',
              padding: '1rem',
              boxShadow: '4px 4px 0px #000000',
              textAlign: 'left',
            }}>
              <div style={{ fontSize: '0.72rem', color: '#666', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.75rem', fontWeight: 700 }}>
                Select modules to scan
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.5rem' }}>
                {scanModulesDef.map(mod => {
                  const isSelected = selectedModules.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: '0.6rem',
                        padding: '0.6rem 0.75rem',
                        background: isSelected ? 'rgba(72, 186, 52, 0.08)' : '#f9f9f9',
                        border: `2px solid ${isSelected ? '#48ba34' : '#e0e0e0'}`,
                        borderRadius: '8px',
                        cursor: mod.required ? 'not-allowed' : 'pointer',
                        opacity: mod.required ? 0.7 : 1,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={mod.required}
                        onChange={() => !mod.required && toggleModule(mod.id)}
                        style={{ marginTop: '2px', accentColor: '#48ba34' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#111' }}>
                          {mod.label}
                          {mod.required && <span style={{ fontSize: '0.65rem', color: '#48ba34', marginLeft: '0.4rem', fontWeight: 600 }}>REQUIRED</span>}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#666', lineHeight: 1.3 }}>{mod.desc}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setSelectedModules(['tls', 'vpn', 'api', 'headers', 'dnssec', 'ecosystem'])}
                  style={{
                    background: 'transparent', border: '1px solid #ccc', borderRadius: '6px',
                    padding: '0.3rem 0.75rem', fontSize: '0.75rem', cursor: 'pointer', color: '#666',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedModules(['tls'])}
                  style={{
                    background: 'transparent', border: '1px solid #ccc', borderRadius: '6px',
                    padding: '0.3rem 0.75rem', fontSize: '0.75rem', cursor: 'pointer', color: '#666',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  TLS Only
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Scan Scope Selector */}
        <div style={{ maxWidth: '640px', margin: '0 auto 1.25rem' }}>
          <div style={{
            fontSize: '0.72rem', color: '#666', fontFamily: 'var(--font-mono)',
            textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem',
            fontWeight: 700, textAlign: 'left',
          }}>
            Scan Scope
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
            {scanScopeDef.map(scope => {
              const isSelected = scanScope === scope.id;
              const ScopeIcon = scope.icon;
              return (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setScanScope(scope.id)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                    gap: '0.4rem', padding: '0.75rem',
                    background: isSelected ? `${scope.color}10` : '#FFFFFF',
                    border: `3px solid ${isSelected ? scope.color : '#e0e0e0'}`,
                    borderRadius: '10px', cursor: 'pointer', textAlign: 'left',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? `3px 3px 0px ${scope.color}40` : 'none',
                    transform: isSelected ? 'translate(-1px, -1px)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ScopeIcon size={16} color={isSelected ? scope.color : '#999'} />
                    <span style={{
                      fontSize: '0.78rem', fontWeight: 800, color: isSelected ? '#111' : '#666',
                      fontFamily: 'var(--font-mono)',
                    }}>
                      {scope.id.toUpperCase()}
                    </span>
                    {isSelected && (
                      <CheckCircle2 size={14} color={scope.color} style={{ marginLeft: 'auto' }} />
                    )}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#888', lineHeight: 1.35 }}>
                    {scope.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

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
              style={{
                background: '#FFFFFF',
                border: '2px solid #000000',
                borderRadius: '8px',
                padding: '0.25rem 0.75rem',
                color: '#111111',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                transition: 'all 0.2s ease',
                position: 'relative',
                boxShadow: '3px 3px 0px #000000',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = 'translate(2px, 2px)';
                e.currentTarget.style.boxShadow = '1px 1px 0px #000000';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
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
              background: bulkMode ? '#FFD400' : '#fceecc',
              border: '3px solid #000000',
              borderRadius: '8px',
              padding: '0.5rem 1.25rem',
              color: '#111111',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s',
              boxShadow: '4px 4px 0px #000000',
              textTransform: 'uppercase',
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
                  background: '#FFFFFF',
                  border: '3px solid #000000',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  fontFamily: 'var(--font-mono)',
                  color: '#111111',
                  outline: 'none',
                  resize: 'vertical',
                  lineHeight: 1.6,
                  boxShadow: '3px 3px 0px #000000',
                }}
              />
              <button
                type="submit"
                disabled={bulkLoading}
                className="btn-primary cyber-btn"
                style={{
                  marginTop: '0.75rem',
                  padding: '0.75rem 2rem',
                  background: '#FFD400',
                  border: '3px solid #000000',
                  color: '#111111',
                  fontWeight: 800,
                  cursor: bulkLoading ? 'wait' : 'pointer',
                  fontSize: '0.9rem',
                  borderRadius: '8px',
                  opacity: bulkLoading ? 0.7 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  boxShadow: '4px 4px 0px #000000',
                  textTransform: 'uppercase',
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
                background: '#fceecc',
                border: '4px solid #000000',
                borderRadius: '12px',
                boxShadow: '8px 8px 0px #000000',
                color: '#111111',
              }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#111111', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} /> Bulk scan launched
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem' }}>
                  ID: {bulkResult.bulk_scan_id}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {(bulkResult.scans || []).map((s, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: '#FFFFFF', borderRadius: '6px', border: '2px solid #000000' }}>
                      <span style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)', color: '#111111' }}>{s.domain}</span>
                      <Link
                        to={`/scan/${s.scan_id}?domain=${encodeURIComponent(s.domain)}`}
                        style={{ fontSize: '0.8rem', color: '#00C2FF', textDecoration: 'none', fontWeight: 700 }}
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
      <div style={{
        maxWidth: '860px',
        margin: '0 auto 4rem',
        padding: '2.5rem',
        background: '#fceecc',
        border: '4px solid #000000',
        borderRadius: '12px',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '8px 8px 0px #000000',
        color: '#111111'
      }}>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <h2 style={{
            fontSize: '1.35rem',
            fontWeight: 900,
            color: '#111111',
            letterSpacing: '-0.01em',
            fontFamily: "'Roboto Slab', serif",
            textTransform: 'uppercase'
          }}>
            What it finds that SSL Labs doesn't
          </h2>
        </div>
        <p style={{ color: '#333333', fontSize: '0.82rem', marginBottom: '2rem', fontFamily: 'var(--font-mono)' }}>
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
              background: i < visibleFeatures ? '#FFFFFF' : 'transparent',
              borderRadius: '8px',
              border: i < visibleFeatures ? '2px solid #000000' : '2px solid transparent',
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
                background: '#00C2FF',
                color: '#111111',
                border: '2px solid #000000',
                animation: i < visibleFeatures ? 'checkPop 0.3s ease-out' : 'none'
              }}>
                {item.icon}
              </div>
              <div style={{ flex: 1 }}>
                <span style={{ color: '#111111', fontSize: '0.9rem', lineHeight: 1.5 }}>{item.text}</span>
                {item.unique && (
                  <span style={{
                    display: 'inline-block',
                    marginLeft: '0.5rem',
                    padding: '1px 7px',
                    fontSize: '0.6rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-mono)',
                    color: '#111111',
                    background: '#8B5CF6',
                    border: '2px solid #000000',
                    borderRadius: '999px',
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
              background: '#fceecc',
              border: '4px solid #000000',
              borderRadius: '12px',
              boxShadow: '8px 8px 0px #000000',
              color: '#111111',
              transition: 'all 0.2s ease'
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
            fontWeight: 900,
            color: 'var(--text-primary)',
            letterSpacing: '-0.01em',
            marginBottom: '0.5rem',
            fontFamily: "'Roboto Slab', serif",
            textTransform: 'uppercase'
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
            height: '3px',
            background: '#000000',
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
            background: '#FFD400',
            borderRadius: '3px',
            zIndex: 1,
            transition: 'left 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
            border: '1px solid #000000',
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
                  background: activeStep === i ? '#FFD400' : '#fceecc',
                  border: '3px solid #000000',
                  borderRadius: '12px',
                  position: 'relative',
                  transition: 'all 0.2s ease',
                  transform: activeStep === i ? 'translate(-2px, -2px)' : 'none',
                  boxShadow: activeStep === i ? '10px 10px 0px #000000' : '6px 6px 0px #000000',
                  textAlign: 'center',
                  color: '#111111'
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
                  background: activeStep === i ? '#48ba34' : '#FFFFFF',
                  color: '#111111',
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--font-mono)',
                  transition: 'all 0.2s ease',
                  border: '2px solid #000000'
                }}>
                  {i + 1}
                </div>

                {/* Icon */}
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  background: activeStep === i ? '#111111' : '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 0.75rem',
                  color: activeStep === i ? '#FFD400' : '#111111',
                  border: '2px solid #000000',
                  transition: 'all 0.2s ease'
                }}>
                  {step.icon}
                </div>

                <div style={{
                  color: '#111111',
                  fontSize: '0.65rem',
                  fontFamily: 'var(--font-mono)',
                  marginBottom: '0.4rem',
                  fontWeight: 700
                }}>
                  {step.time}
                </div>
                <div style={{
                  color: '#111111',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  marginBottom: '0.5rem',
                  textTransform: 'uppercase'
                }}>
                  {step.title}
                </div>
                <div style={{ color: '#333333', fontSize: '0.78rem', lineHeight: 1.5 }}>
                  {step.desc}
                </div>

                {/* Arrow connector (not on last) */}
                {i < 4 && (
                  <div style={{
                    position: 'absolute',
                    right: '-12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#000000',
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
        background: '#fceecc',
        border: '4px solid #000000',
        borderRadius: '12px',
        boxShadow: '8px 8px 0px #000000',
        color: '#111111'
      }}>
        <h2 style={{
          fontSize: '1.25rem',
          fontWeight: 900,
          marginBottom: '1.5rem',
          color: '#111111',
          fontFamily: "'Roboto Slab', serif",
          textTransform: 'uppercase'
        }}>
          Sample scan output
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem' }}>
          {/* Bank QMS */}
          <div style={{
            padding: '1.5rem',
            background: '#FFFFFF',
            borderRadius: '12px',
            textAlign: 'center',
            border: '3px solid #000000',
            boxShadow: '5px 5px 0px #000000'
          }}>
            <div style={{ color: '#333333', fontSize: '0.75rem', marginBottom: '0.75rem', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
              BANK QMS
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 900, color: '#FFD400' }}>74</div>
            <div style={{ color: '#111111', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}><div style={{width: 8, height:8, borderRadius: '50%', background: '#FFD400', border: '2px solid #000'}}></div> Migration-Possible</div>
          </div>

          {/* Ecosystem QMS */}
          <div style={{
            padding: '1.5rem',
            background: '#FFFFFF',
            borderRadius: '12px',
            textAlign: 'center',
            position: 'relative',
            border: '3px solid #000000',
            boxShadow: '5px 5px 0px #000000'
          }}>
            <div style={{
              position: 'absolute',
              top: '0.5rem',
              right: '0.75rem',
              color: '#111111',
              fontSize: '0.65rem',
              fontFamily: 'var(--font-mono)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              background: '#FF4D4D',
              padding: '3px 8px',
              borderRadius: '999px',
              border: '2px solid #000000',
              fontWeight: 700
            }}>
              <AlertTriangle size={11} /> KEY RISK
            </div>
            <div style={{ color: '#333333', fontSize: '0.75rem', marginBottom: '0.75rem', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
              ECOSYSTEM QMS
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 900, color: '#FF4D4D' }}>39</div>
            <div style={{ color: '#111111', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}><div style={{width: 8, height:8, borderRadius: '50%', background: '#FF4D4D', border: '2px solid #000'}}></div> Migration-At-Risk</div>
            <div style={{ color: '#333333', fontSize: '0.8rem', marginTop: '0.5rem' }}>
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
                borderRadius: '12px',
                background: '#fceecc',
                border: '3px solid #000000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#111111',
                fontSize: '0.7rem',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.05em',
                boxShadow: '4px 4px 0px #000000'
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
                fontWeight: 900,
                color: '#48ba34',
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
        background: '#fceecc',
        border: '4px solid #000000',
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1.5rem',
        flexWrap: 'wrap',
        boxShadow: '8px 8px 0px #000000',
        color: '#111111'
      }}>
        <div>
          <h3 style={{
            fontSize: '1.1rem',
            fontWeight: 900,
            color: '#111111',
            marginBottom: '0.4rem',
            fontFamily: "'Roboto Slab', serif",
            textTransform: 'uppercase'
          }}>
            See CryptoPulse in action
          </h3>
          <p style={{
            fontSize: '0.82rem',
            color: '#333333',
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
            background: '#FFD400',
            border: '3px solid #000000',
            borderRadius: '8px',
            color: '#111111',
            textDecoration: 'none',
            fontSize: '0.88rem',
            fontWeight: 800,
            whiteSpace: 'nowrap',
            transition: 'all 0.2s ease',
            boxShadow: '4px 4px 0px #000000',
            textTransform: 'uppercase'
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(2px, 2px)';
            e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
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
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: '#fceecc',
            border: '3px solid #000000',
            borderRadius: '8px',
            color: '#111111',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 800,
            transition: 'all 0.2s ease',
            boxShadow: '4px 4px 0px #000000',
            textTransform: 'uppercase',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(2px, 2px)';
            e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
          }}
        >
          <FileText size={16} /> View Sample Report
        </Link>
        <Link 
          to="/pricing"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: '#fceecc',
            border: '3px solid #000000',
            borderRadius: '8px',
            color: '#111111',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 800,
            transition: 'all 0.2s ease',
            boxShadow: '4px 4px 0px #000000',
            textTransform: 'uppercase',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(2px, 2px)';
            e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
          }}
        >
          <DollarSign size={16} /> See Pricing
        </Link>
        <Link 
          to="/methodology"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.875rem 1.5rem',
            background: '#fceecc',
            border: '3px solid #000000',
            borderRadius: '8px',
            color: '#111111',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 800,
            transition: 'all 0.2s ease',
            boxShadow: '4px 4px 0px #000000',
            textTransform: 'uppercase',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(2px, 2px)';
            e.currentTarget.style.boxShadow = '2px 2px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
          }}
        >
          <BookOpen size={16} /> Methodology
        </Link>
      </div>
    </div>
  );
}
