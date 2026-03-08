import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Code2, Copy, CheckCircle2, ExternalLink } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

const METHOD_COLORS = {
  GET: '#00ff94',
  POST: '#00b4ff',
  PUT: '#f59e0b',
  DELETE: '#ef4444',
};

export default function ApiDocs() {
  const [docs, setDocs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    const fetchDocs = async () => {
      try {
        const resp = await fetch(`${API_BASE}/api/docs-info`);
        if (resp.ok) setDocs(await resp.json());
      } catch { /* ignore */ }
      setLoading(false);
    };
    fetchDocs();
  }, []);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  if (loading) {
    return <div className="container" style={{ padding: '4rem 24px', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading API documentation...</div>;
  }

  const endpoints = docs?.endpoints || [];

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '900px' }}>
      <Link to="/settings" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem' }}>
        <ArrowLeft size={14} /> Back to Settings
      </Link>

      <div className="cyber-hover" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', paddingBottom: '1rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <Code2 size={24} color="var(--accent-cyan)" />
        <h1 className="glow-hover" style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>CryptoPulse API</h1>
      </div>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
        {docs?.description || 'REST API for quantum-readiness scanning and assessment'}
      </p>

      {/* Base URL */}
      <div className="card-hover" style={{ padding: '1rem', background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.15)', borderRadius: '10px', marginBottom: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
        <div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>BASE URL</div>
          <code style={{ color: 'var(--accent-cyan)', fontSize: '0.9rem' }}>{API_BASE}</code>
        </div>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>v{docs?.version || '2.0'}</div>
      </div>

      {/* Rate Limits */}
      {docs?.rate_limits && (
        <div className="pulse-hover" style={{ padding: '1rem 1.5rem', background: 'rgba(249, 115, 22, 0.1)', border: '2px solid rgba(249, 115, 22, 0.25)', borderRadius: '10px', marginBottom: '2rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          <div style={{ fontWeight: 600, color: '#f97316', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Rate Limits</div>
          {Object.entries(docs.rate_limits).map(([tier, limit]) => (
            <div key={tier} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{tier}</span>
              <span style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{limit}</span>
            </div>
          ))}
        </div>
      )}

      {/* Endpoints */}
      <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem' }}>Endpoints</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {endpoints.map((ep, i) => (
          <div className="cyber-input" key={i} style={{ padding: '1rem 1.25rem', background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.1)', borderRadius: '10px', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem' }}>
              <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: METHOD_COLORS[ep.method] || 'var(--text-primary)', background: `${METHOD_COLORS[ep.method] || '#888'}15` }}>
                {ep.method}
              </span>
              <code style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 500 }}>{ep.path}</code>
              <button onClick={() => copyToClipboard(`curl ${API_BASE}${ep.path}`, i)}
                style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px' }}>
                {copied === i ? <CheckCircle2 size={14} color="#00ff94" /> : <Copy size={14} />}
              </button>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{ep.description}</div>
            {ep.body && (
              <div style={{ marginTop: '0.5rem', padding: '0.5rem', background: 'var(--bg-main)', borderRadius: '6px', fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Body: {JSON.stringify(ep.body)}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* OpenAPI link */}
      <div style={{ marginTop: '2rem', textAlign: 'center' }}>
        <a href={`${API_BASE}/docs`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.9rem' }}>
          <ExternalLink size={14} /> Interactive Swagger UI (FastAPI auto-docs)
        </a>
      </div>
    </div>
  );
}
