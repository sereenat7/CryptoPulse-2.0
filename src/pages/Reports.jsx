import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { fetchTierConfig, getTierConfig, getTierFromQms, getTierColor, getTierLabel } from '../tierConfig';
import { ArrowLeft, Download, FileText, Wrench, Package, Scale, ShieldAlert, ShieldCheck, AlertTriangle, CheckCircle2, Network, Loader } from 'lucide-react';
import { API_BASE } from '../config';

export default function Reports() {
  const { scanId } = useParams();
  const [results, setResults] = useState(null);
  const [cbom, setCbom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('executive');
  const [copyLabel, setCopyLabel] = useState('Copy');
  const [pdfLoading, setPdfLoading] = useState(false);
  useLanguage();

  useEffect(() => {
    const fetchData = async () => {
      // Helper to get cached results from localStorage
      const getCachedResults = () => {
        try {
          const cached = localStorage.getItem(`cryptopulse_result_${scanId}`);
          if (cached) return JSON.parse(cached);
        } catch { /* ignore */ }
        return null;
      };

      // Helper to cache results in localStorage
      const cacheResults = (result) => {
        try {
          localStorage.setItem(`cryptopulse_result_${scanId}`, JSON.stringify(result));
        } catch { /* ignore storage errors */ }
      };

      try {
        const [resResults, resCbom] = await Promise.all([
          fetch(`${API_BASE}/api/results/${scanId}`),
          fetch(`${API_BASE}/api/cbom/${scanId}`),
        ]);

        let resultsData = null;
        let cbomData = null;

        if (resResults.ok) {
          resultsData = await resResults.json();
          setResults(resultsData);
          cacheResults(resultsData);
        } else {
          // Try localStorage cache
          const cached = getCachedResults();
          if (cached) {
            resultsData = cached;
            setResults(cached);
          }
        }

        if (resCbom.ok) {
          cbomData = await resCbom.json();
          setCbom(cbomData);
        }

        if (!resultsData && !cbomData) {
          setError('Scan data not found. The scan may have expired.');
        }
      } catch {
        // Try localStorage cache on network error
        const cached = getCachedResults();
        if (cached) {
          setResults(cached);
        } else {
          setError('Could not connect to backend server.');
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    fetchTierConfig();
  }, [scanId]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)' }}>Loading report data...</div>
      </div>
    );
  }

  if (error || (!results && !cbom)) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <AlertTriangle size={22} color="#f59e0b" />
          <h2 style={{ color: 'var(--text-primary)', margin: 0 }}>No Report Data</h2>
        </div>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{error}</p>
        <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}><ArrowLeft size={14} /> Run a new scan</Link>
      </div>
    );
  }

  const domain = results?.scanMeta?.domain || results?.domain || scanId;
  const bankQms = results?.bankQms ?? null;
  const bankTier = getTierFromQms(bankQms);
  const ecosystemQms = results?.ecosystemQms ?? null;
  const tlsVersion = results?.tlsVersion || '—';
  const keyInfo = results?.keyInfo || {};
  const cipherSuite = results?.cipherSuite || '—';
  const vendors = results?.vendors || [];
  const horizon = results?.confidentialityHorizon || {};
  const hndlStatus = results?.hndlStatus || 'UNKNOWN';
  const scanTime = results?.scanMeta?.scanTime || results?.scanTime || '—';
  const scanDate = results?.scanMeta?.scanDate || new Date().toISOString().split('T')[0];
  const regulatoryMapping = cbom?.regulatoryMapping || results?.regulatoryMapping || {};

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopyLabel('Copied!');
    setTimeout(() => setCopyLabel('Copy'), 2000);
  };

  const handleDownloadCbom = () => {
    if (!cbom) return;
    const blob = new Blob([JSON.stringify(cbom, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cbom-${domain}-${scanDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReport = () => {
    const report = generateTextReport();
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report-${domain}-${scanDate}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    try {
      const resp = await fetch(`${API_BASE}/api/reports/${scanId}/pdf`);
      if (!resp.ok) throw new Error('PDF generation failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cryptopulse_${domain}_${scanDate}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('PDF generation failed: ' + err.message);
    } finally {
      setPdfLoading(false);
    }
  };

  const generateTextReport = () => {
    const lines = [
      `CRYPTOPULSE SCAN REPORT`,
      `========================`,
      `Domain: ${domain}`,
      `Scan Date: ${scanDate}`,
      `Scan Duration: ${scanTime}`,
      ``,
      `QUANTUM MIGRATION SCORE`,
      `-----------------------`,
      `Bank QMS: ${bankQms ?? '—'}/100 (${getTierLabel(bankQms)})`,
      `Ecosystem QMS: ${ecosystemQms ?? '—'}/100`,
      ``,
      `TLS CONFIGURATION`,
      `------------------`,
      `TLS Version: ${tlsVersion}`,
      `Key Algorithm: ${keyInfo.algorithm || '—'}-${keyInfo.size || '—'}`,
      `Cipher Suite: ${cipherSuite}`,
      ``,
      `CONFIDENTIALITY HORIZON`,
      `-----------------------`,
      `Status: ${typeof horizon === 'object' ? horizon.status || '—' : horizon}`,
      `Year: ${typeof horizon === 'object' ? horizon.year || '—' : '—'}`,
      ``,
      `HARVEST NOW DECRYPT LATER`,
      `-------------------------`,
      `Status: ${hndlStatus}`,
      ``,
      `VENDORS (${vendors.length})`,
      `----------`,
      ...vendors.map(v => `  ${v.name || 'Unknown'} — Role: ${v.role || '?'} — QMS: ${v.qms ?? '?'} — TLS: ${v.tlsVersion || '?'}`),
      ``,
      `REGULATORY COMPLIANCE`,
      `---------------------`,
      ...Object.entries(regulatoryMapping).map(([k, v]) => `  ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`),
      ``,
      `Generated by CryptoPulse — https://cryptopulse.in`,
    ];
    return lines.join('\n');
  };

  const tabs = [
    { id: 'executive', label: 'Executive Brief', icon: FileText },
    { id: 'technical', label: 'Technical Report', icon: Wrench },
    { id: 'cbom', label: 'CBOM JSON', icon: Package },
    { id: 'regulatory', label: 'Regulatory', icon: Scale },
  ];

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1000px' }}>
      <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem' }}>
        <ArrowLeft size={14} /> Back to results
      </Link>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={22} color="var(--accent-cyan)" /> Scan Report — {domain}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Scanned {scanDate} · Duration: {scanTime}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button onClick={handleDownloadPdf} disabled={pdfLoading}
            style={{ padding: '0.5rem 1rem', background: '#4b0082', border: '3px solid #000000', borderRadius: '6px', color: '#ffffff', cursor: 'pointer', fontSize: '0.85rem', opacity: pdfLoading ? 0.6 : 1, fontWeight: 700, boxShadow: '4px 4px 0px #000000', transition: 'none' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>{pdfLoading ? <><Loader size={14} /> Generating...</> : <><Download size={14} /> PDF Report</>}</span>
          </button>
          <button onClick={handleDownloadReport}
            style={{ padding: '0.5rem 1rem', background: '#00b4ff', border: '3px solid #000000', borderRadius: '6px', color: '#111111', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, boxShadow: '4px 4px 0px #000000', transition: 'none' }}>
            <Download size={14} /> Download Report
          </button>
          {cbom && (
            <button onClick={handleDownloadCbom}
              style={{ padding: '0.5rem 1rem', background: '#48ba34', border: '3px solid #000000', borderRadius: '6px', color: '#111111', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, boxShadow: '4px 4px 0px #000000', transition: 'none' }}>
              <Download size={14} /> Download CBOM
            </button>
          )}
        </div>
      </div>

      {/* Tab Navigation */}
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '2rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0' }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '0.75rem 1.25rem', border: 'none', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 500,
              background: activeTab === tab.id ? 'var(--bg-surface)' : 'transparent',
              color: activeTab === tab.id ? 'var(--accent-cyan)' : 'var(--text-muted)',
              borderBottom: activeTab === tab.id ? '2px solid var(--accent-cyan)' : '2px solid transparent',
              borderRadius: '8px 8px 0 0',
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
            }}>
            <tab.icon size={15} /> {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'executive' && (
        <div>
          {/* Score Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', fontWeight: 700, color: getTierColor(bankQms) }}>{bankQms ?? '—'}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Bank QMS</div>
              <div style={{ color: getTierColor(bankQms), fontSize: '0.85rem', fontWeight: 600, marginTop: '0.25rem' }}>{getTierLabel(bankQms)}</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', fontWeight: 700, color: getTierColor(ecosystemQms) }}>{ecosystemQms ?? '—'}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Ecosystem QMS</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', fontWeight: 700, color: hndlStatus === 'OPEN' ? '#ef4444' : '#48ba34', display: 'flex', justifyContent: 'center' }}>
                {hndlStatus === 'OPEN' ? <ShieldAlert size={36} /> : <ShieldCheck size={36} />}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>HNDL Status</div>
              <div style={{ color: hndlStatus === 'OPEN' ? '#ef4444' : '#48ba34', fontSize: '0.85rem', fontWeight: 600, marginTop: '0.25rem' }}>
                {hndlStatus}
              </div>
            </div>
          </div>

          {/* Executive Summary */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>Executive Summary</h2>
            <div style={{ color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: '0.95rem' }}>
              <p style={{ marginBottom: '1rem' }}>
                <strong>{domain}</strong> was scanned on {scanDate} using CryptoPulse's 5-layer assessment pipeline.
                The scan identified {vendors.length} vendor{vendors.length !== 1 ? 's' : ''} in the cryptographic ecosystem
                through CT log analysis, CNAME chain resolution, and DNS inspection.
              </p>
              <p style={{ marginBottom: '1rem' }}>
                The organization scored <strong style={{ color: getTierColor(bankQms) }}>{bankQms ?? '—'}/100</strong> on the
                Quantum Migration Score (QMS), placing it in the <strong style={{ color: getTierColor(bankQms) }}>{getTierLabel(bankQms)}</strong> tier.
                {bankQms !== null
                  ? (['migration-ready', 'leader', 'advanced'].includes(bankTier)
                    ? ' This indicates strong readiness for post-quantum cryptography migration.'
                    : bankTier === 'moderate'
                      ? ' Moderate work is needed to prepare for quantum-safe migration.'
                      : ' Significant infrastructure changes are needed before quantum threats materialize.')
                  : ''}
              </p>
              <p style={{ marginBottom: '1rem' }}>
                TLS configuration uses <strong>{tlsVersion}</strong> with <strong>{keyInfo.algorithm || '—'}-{keyInfo.size || '—'}</strong> keys
                and <strong>{cipherSuite}</strong> cipher suite.
              </p>
              {typeof horizon === 'object' && horizon.year && (
                <p>
                  The <strong>Confidentiality Horizon</strong> is estimated at {' '}
                  <strong style={{ color: horizon.status === 'SAFE' ? '#48ba34' : '#f59e0b' }}>{horizon.year}</strong>,
                  meaning data encrypted today should remain secure until that year under current threat models.
                </p>
              )}
            </div>
          </div>

          {/* Key Findings */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>Key Findings</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <Finding good={tlsVersion === 'TLSv1.3'} label="TLS Version" value={tlsVersion}
                desc={tlsVersion === 'TLSv1.3' ? 'Using latest TLS version' : 'Upgrade recommended'} />
              <Finding good={keyInfo.size >= 256} label="Key Strength"
                value={`${keyInfo.algorithm || '—'}-${keyInfo.size || '—'}`}
                desc={keyInfo.size >= 256 ? 'Strong key size' : 'Consider upgrading key size'} />
              <Finding good={vendors.length <= 5} label="Ecosystem Size"
                value={`${vendors.length} vendors`}
                desc={vendors.length <= 5 ? 'Manageable supply chain' : 'Large supply chain — audit recommended'} />
              <Finding good={hndlStatus !== 'OPEN'} critical={hndlStatus === 'OPEN'} label="HNDL Risk"
                value={hndlStatus}
                desc={hndlStatus === 'OPEN' ? 'Harvest Now Decrypt Later risk window is OPEN' : 'HNDL risk monitored'} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'technical' && (
        <div>
          {/* TLS Details */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>TLS Configuration</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
              <InfoBlock label="TLS Version" value={tlsVersion} />
              <InfoBlock label="Key Algorithm" value={keyInfo.algorithm || '—'} />
              <InfoBlock label="Key Size" value={`${keyInfo.size || '—'} bits`} />
              <InfoBlock label="Cipher Suite" value={cipherSuite} />
            </div>
          </div>

          {/* QMS Breakdown */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>QMS Factor Breakdown</h2>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Weighted across {Object.keys(results?.layersSummary || getTierConfig().layers || {}).length} layers. Higher = more quantum-ready.
            </div>
            {(results?.layersSummary ? Object.entries(results.layersSummary) : Object.entries(getTierConfig().layers || {})).map(([key, f]) => (
              <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--border-color)' }}>
                <div>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{f.label || key}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginLeft: '0.5rem' }}>({f.weight ? `${Math.round(f.weight * 100)}%` : `${f.weight_pct || '—'}%`})</span>
                </div>
                <span style={{ color: (f.average_score ?? f.score) != null ? 'var(--accent-cyan)' : 'var(--text-muted)', fontSize: '0.9rem', fontWeight: (f.average_score ?? f.score) != null ? 600 : 400 }}>
                  {(f.average_score ?? f.score) != null ? Math.round(f.average_score ?? f.score) : '—'}
                </span>
              </div>
            ))}
          </div>

          {/* Vendor Table */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>
              Vendor Ecosystem ({vendors.length})
            </h2>
            {vendors.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={thStyle}>Vendor</th>
                      <th style={thStyle}>Role</th>
                      <th style={thStyle}>QMS</th>
                      <th style={thStyle}>TLS</th>
                      <th style={thStyle}>Tier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.map((v, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={tdStyle}>{v.name || 'Unknown'}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem' }}>{v.role || '—'}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: getTierColor(v.qms) }}>{v.qms ?? '—'}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{v.tlsVersion || '—'}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem' }}>{v.tier || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>No vendors discovered</p>
            )}
          </div>
        </div>
      )}

      {activeTab === 'cbom' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Cryptographic Bill of Materials (CycloneDX 1.5)
            </h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => handleCopy(JSON.stringify(cbom || {}, null, 2))}
                style={{ padding: '0.4rem 1rem', background: '#ffffff', border: '2px solid #000000', borderRadius: '6px', color: '#111111', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                {copyLabel}
              </button>
              {cbom && (
                <button onClick={handleDownloadCbom}
                  style={{ padding: '0.4rem 1rem', background: '#fceecc', border: '2px solid #000000', borderRadius: '6px', color: '#111111', cursor: 'pointer', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
                  <Download size={13} /> Download
                </button>
              )}
            </div>
          </div>
          {cbom ? (
            <pre style={{
              background: '#ffffff', border: '2px solid #000000', borderRadius: '12px',
              padding: '1.5rem', overflow: 'auto', maxHeight: '600px', fontSize: '0.8rem',
              fontFamily: 'var(--font-mono)', color: '#111111', lineHeight: 1.6,
            }}>
              {JSON.stringify(cbom, null, 2)}
            </pre>
          ) : (
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '2rem', textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)' }}>CBOM not available — run a full scan to generate it</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'regulatory' && (
        <div>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>Regulatory Compliance Mapping</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              How this scan maps to current and upcoming regulatory requirements.
            </p>
            {Object.keys(regulatoryMapping).length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {Object.entries(regulatoryMapping).map(([key, value]) => (
                  <div key={key} style={{ padding: '1rem', background: 'rgba(0, 180, 255, 0.04)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>{key}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6 }}>
                      {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <RegBlock title="NIST IR 8547" status={['migration-ready', 'advanced', 'leader', 'moderate'].includes(bankTier) ? 'partial' : 'non-compliant'}
                  desc="Transition to Post-Quantum Cryptography Standards. Organizations must inventory cryptographic assets and create migration plans." />
                <RegBlock title="India NQM (Feb 2026)" status={['migration-ready', 'advanced', 'leader'].includes(bankTier) ? 'on-track' : 'at-risk'}
                  desc="National Quantum Mission mandates quantum-safe encryption for critical financial infrastructure by 2026." />
                <RegBlock title="RBI Master Directions" status={bankTier !== 'critical' && bankTier !== 'at-risk' ? 'partial' : 'non-compliant'}
                  desc="RBI cyber security framework requires banks to implement controls against emerging cryptographic threats." />
                <RegBlock title="SEBI Circular" status="monitoring"
                  desc="Securities market infrastructure operators must maintain cryptographic resilience. Quantum readiness guidelines pending." />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Navigation */}
      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '2rem', flexWrap: 'wrap' }}>
        <Link to={`/results/${scanId}`} style={{ padding: '0.75rem 1.5rem', color: 'var(--accent-cyan)', textDecoration: 'none', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '8px', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <ArrowLeft size={14} /> Results Dashboard
        </Link>
        <Link to={`/ecosystem/${scanId}`} style={{ padding: '0.75rem 1.5rem', color: '#a78bfa', textDecoration: 'none', border: '1px solid rgba(167, 139, 250, 0.3)', borderRadius: '8px', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <Network size={14} /> Ecosystem Graph
        </Link>
      </div>
    </div>
  );
}

function Finding({ good, critical, label, value, desc }) {
  const Icon = critical ? ShieldAlert : good ? CheckCircle2 : AlertTriangle;
  const color = critical ? '#ef4444' : good ? '#48ba34' : '#f59e0b';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem', borderRadius: '8px', background: 'rgba(0, 180, 255, 0.03)' }}>
      <Icon size={20} color={color} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '0.9rem' }}>{label}: {value}</div>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{desc}</div>
      </div>
    </div>
  );
}

function InfoBlock({ label, value }) {
  return (
    <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'rgba(0, 180, 255, 0.04)' }}>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>{label}</div>
      <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', wordBreak: 'break-all' }}>{value}</div>
    </div>
  );
}

function RegBlock({ title, status, desc }) {
  const statusColors = { 'on-track': '#48ba34', 'partial': '#f59e0b', 'non-compliant': '#ef4444', 'monitoring': '#6b7280' };
  const statusLabels = { 'on-track': 'On Track', 'partial': 'Partial', 'non-compliant': 'Non-Compliant', 'monitoring': 'Monitoring' };
  return (
    <div style={{ padding: '1rem', background: 'rgba(0, 180, 255, 0.04)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.95rem' }}>{title}</div>
        <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '10px', color: statusColors[status], background: `${statusColors[status]}18`, fontWeight: 600 }}>
          {statusLabels[status]}
        </span>
      </div>
      <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6 }}>{desc}</div>
    </div>
  );
}

const thStyle = {
  padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)',
  textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center', borderBottom: '1px solid var(--border-color)',
};

const tdStyle = {
  padding: '0.75rem 1rem', fontSize: '0.9rem', color: 'var(--text-secondary)',
};
