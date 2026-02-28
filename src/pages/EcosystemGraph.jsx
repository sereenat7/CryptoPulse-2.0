import { useParams, Link } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { fetchTierConfig, getTierFromQms, getTierDisplay, getTierColor, getTierLabel } from '../tierConfig';
import {
  AlertTriangle, ArrowLeft, FileText, Network, Building2, CreditCard, Globe, Wrench, Lock, Radio, Cloud, Settings,
  Download, FileJson, Image as ImageIcon, ShieldAlert, ExternalLink
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

const ROLE_COLORS = {
  bank: '#00b4ff',
  payment: '#00ff94',
  cdn: '#f59e0b',
  vendor: '#a78bfa',
  ca: '#f97316',
  dns: '#ec4899',
  hosting: '#06b6d4',
  unknown: '#6b7280',
};

const ROLE_ICONS = {
  bank: Building2, payment: CreditCard, cdn: Globe, vendor: Wrench, ca: Lock, dns: Radio, hosting: Cloud, unknown: Settings,
};

export default function EcosystemGraph() {
  const { scanId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [viewMode, setViewMode] = useState('graph'); // graph | list
  const svgRef = useRef(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/results/${scanId}`);
        if (response.ok) {
          const result = await response.json();
          setData(result);
        } else {
          setError('Scan results not found');
        }
      } catch (err) {
        setError('Could not connect to backend server.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    fetchTierConfig();
  }, [scanId]);

  // Export SVG
  const exportSvg = () => {
    if (!svgRef.current) return;
    const svgEl = svgRef.current;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecosystem-${domain}-${scanId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export JSON
  const exportJson = () => {
    const exportData = {
      domain,
      scanId,
      ecosystemQms,
      vendorCount: vendors.length,
      vendors: vendors.map(v => ({
        name: v.name, domain: v.domain, role: v.role, qms: v.qms,
        tlsVersion: v.tlsVersion, tier: v.tier,
        threatActors: v.threatActors, cnameChain: v.cnameChain,
      })),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecosystem-${domain}-${scanId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)' }}>Loading ecosystem data...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <AlertTriangle size={22} color="#f59e0b" />
          <h2 style={{ color: 'var(--text-primary)', margin: 0 }}>No Data Available</h2>
        </div>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{error || 'Scan results not available'}</p>
        <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}><ArrowLeft size={14} /> Run a new scan</Link>
      </div>
    );
  }

  const vendors = data.vendors || [];
  const domain = data.scanMeta?.domain || data.domain || scanId;
  const ecosystemQms = data.ecosystemQms ?? data.bankQms ?? null;

  // Calculate ecosystem risk
  const lowQmsVendors = vendors.filter(v => v.qms !== null && v.qms !== undefined && v.qms < 50);
  const hasSystemicRisk = lowQmsVendors.length >= 2;

  // Position nodes in a radial layout (for graph view)
  const centerX = 400;
  const centerY = 300;
  const radius = 200;
  const nodePositions = vendors.map((v, i) => {
    const angle = (2 * Math.PI * i) / Math.max(vendors.length, 1) - Math.PI / 2;
    return {
      ...v,
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle),
    };
  });

  const selectedVendor = selectedNode !== null ? vendors[selectedNode] : null;

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1100px' }}>
      <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem' }}>
        <ArrowLeft size={14} /> Back to results
      </Link>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Network size={22} color="#a78bfa" /> Ecosystem Map — {domain}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {vendors.length} vendor{vendors.length !== 1 ? 's' : ''} discovered via CNAME chains, CT logs & DNS
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Export buttons */}
          <button onClick={exportSvg} title="Export SVG"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem', background: 'var(--bg-surface)', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <ImageIcon size={13} /> SVG
          </button>
          <button onClick={exportJson} title="Export JSON"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem', background: 'var(--bg-surface)', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <FileJson size={13} /> JSON
          </button>
          <div style={{ width: '1px', background: 'var(--border-color)' }} />
          {/* View toggle */}
          <button onClick={() => setViewMode('graph')}
            style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.85rem',
              background: viewMode === 'graph' ? 'rgba(0, 180, 255, 0.15)' : 'var(--bg-surface)', color: viewMode === 'graph' ? 'var(--accent-cyan)' : 'var(--text-secondary)' }}>
            Graph
          </button>
          <button onClick={() => setViewMode('list')}
            style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.85rem',
              background: viewMode === 'list' ? 'rgba(0, 180, 255, 0.15)' : 'var(--bg-surface)', color: viewMode === 'list' ? 'var(--accent-cyan)' : 'var(--text-secondary)' }}>
            List
          </button>
        </div>
      </div>

      {/* Systemic Risk Banner */}
      {hasSystemicRisk && (
        <div style={{
          padding: '1rem 1.5rem', marginBottom: '2rem', borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)',
          display: 'flex', alignItems: 'center', gap: '1rem'
        }}>
          <AlertTriangle size={24} color="#ef4444" />
          <div>
            <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: '0.25rem' }}>SYSTEMIC RISK DETECTED</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              {lowQmsVendors.length} vendors have QMS below 50. A compromise in any shared vendor affects all connected banks.
            </div>
          </div>
        </div>
      )}

      {/* Ecosystem QMS Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: getTierColor(ecosystemQms) }}>{ecosystemQms ?? '—'}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Ecosystem QMS</div>
        </div>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{vendors.length}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Vendors Found</div>
        </div>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: lowQmsVendors.length > 0 ? '#ef4444' : '#00ff94' }}>{lowQmsVendors.length}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>At-Risk Vendors</div>
        </div>
      </div>

      {/* Graph / List View */}
      {viewMode === 'graph' ? (
        <div style={{ position: 'relative', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', marginBottom: '2rem' }}>
          <svg ref={svgRef} width="100%" viewBox="0 0 800 600" style={{ display: 'block' }}>
            <defs>
              <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(0, 180, 255, 0.15)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
            </defs>

            {/* Connection lines */}
            {nodePositions.map((node, i) => (
              <line key={`line-${i}`} x1={centerX} y1={centerY} x2={node.x} y2={node.y}
                stroke={getTierColor(node.qms)} strokeWidth={selectedNode === i ? 2.5 : 1}
                strokeOpacity={selectedNode === null || selectedNode === i ? 0.5 : 0.15}
                strokeDasharray={node.qms !== null && node.qms < 50 ? '6,4' : 'none'} />
            ))}

            {/* Center node (bank) */}
            <circle cx={centerX} cy={centerY} r={40} fill="url(#centerGlow)" stroke="#00b4ff" strokeWidth={2} />
            <text x={centerX} y={centerY + 5} textAnchor="middle" fill="#00b4ff" fontSize="11" fontWeight="600">
              {domain.length > 18 ? domain.slice(0, 16) + '...' : domain}
            </text>

            {/* Vendor nodes */}
            {nodePositions.map((node, i) => {
              const role = node.role || 'unknown';
              const color = ROLE_COLORS[role] || ROLE_COLORS.unknown;
              const isSelected = selectedNode === i;
              return (
                <g key={i} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(isSelected ? null : i)}>
                  <circle cx={node.x} cy={node.y} r={isSelected ? 32 : 26} fill={`${color}15`} stroke={color}
                    strokeWidth={isSelected ? 2.5 : 1.5} strokeOpacity={selectedNode === null || isSelected ? 1 : 0.4} />
                  <text x={node.x} y={node.y + 14} textAnchor="middle" fill={color} fontSize="9" fontWeight="600">
                    {(node.name || 'Unknown').length > 14 ? (node.name || 'Unknown').slice(0, 12) + '...' : node.name || 'Unknown'}
                  </text>
                  {node.qms !== null && node.qms !== undefined && (
                    <text x={node.x + 20} y={node.y - 16} textAnchor="middle" fill={getTierColor(node.qms)} fontSize="10" fontWeight="700">
                      {node.qms}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Legend */}
          <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {Object.entries(ROLE_COLORS).filter(([r]) => vendors.some(v => (v.role || 'unknown') === r)).map(([role, color]) => (
              <span key={role} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: color, display: 'inline-block' }} />
                {role.charAt(0).toUpperCase() + role.slice(1)}
              </span>
            ))}
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              <span style={{ width: '16px', borderBottom: '2px dashed #ef4444', display: 'inline-block' }} />
              At-Risk Link
            </span>
          </div>
        </div>
      ) : (
        /* List View */
        <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden', marginBottom: '2rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-surface)' }}>
                <th style={thStyle}>Vendor</th>
                <th style={thStyle}>Role</th>
                <th style={thStyle}>QMS</th>
                <th style={thStyle}>TLS</th>
                <th style={thStyle}>Tier</th>
                <th style={thStyle}>Threats</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v, i) => {
                const role = v.role || 'unknown';
                return (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }}
                    onClick={() => setSelectedNode(selectedNode === i ? null : i)}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.04)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={tdStyle}>
                      {(() => { const RoleIcon = ROLE_ICONS[role] || ROLE_ICONS.unknown; return <RoleIcon size={14} color={ROLE_COLORS[role]} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />; })()}
                      <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{v.name || 'Unknown'}</span>
                      {v.domain && <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginLeft: '1.75rem' }}>{v.domain}</div>}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ color: ROLE_COLORS[role], fontSize: '0.8rem' }}>{role}</span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ fontWeight: 700, color: getTierColor(v.qms) }}>{v.qms ?? '—'}</span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {v.tlsVersion || '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '10px', color: getTierColor(v.qms), background: `${getTierColor(v.qms)}18` }}>
                        {v.tier || (v.qms !== null ? getTierLabel(v.qms) : '—')}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {v.threatActors?.length > 0 ? v.threatActors.join(', ') : '—'}
                    </td>
                  </tr>
                );
              })}
              {vendors.length === 0 && (
                <tr>
                  <td colSpan="6" style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                    No vendors discovered — try running a full scan
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Enhanced Vendor Detail Panel */}
      {selectedVendor && (
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ color: 'var(--text-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {(() => { const RoleIcon = ROLE_ICONS[selectedVendor.role || 'unknown'] || ROLE_ICONS.unknown; return <RoleIcon size={18} color={ROLE_COLORS[selectedVendor.role || 'unknown']} />; })()}
              {selectedVendor.name || 'Unknown Vendor'}
            </h3>
            <button onClick={() => setSelectedNode(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>
          </div>

          {/* Core metrics grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Domain</div>
              <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>{selectedVendor.domain || '—'}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Role</div>
              <div style={{ color: ROLE_COLORS[selectedVendor.role || 'unknown'], fontWeight: 500 }}>{selectedVendor.role || 'unknown'}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>QMS Score</div>
              <div style={{ color: getTierColor(selectedVendor.qms), fontWeight: 700, fontSize: '1.25rem' }}>{selectedVendor.qms ?? '—'}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>TLS Version</div>
              <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{selectedVendor.tlsVersion || '—'}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Tier</div>
              <div style={{ color: getTierColor(selectedVendor.qms) }}>{selectedVendor.tier || (selectedVendor.qms != null ? getTierLabel(selectedVendor.qms) : '—')}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Endpoints</div>
              <div style={{ color: 'var(--text-primary)' }}>{selectedVendor.endpoint_count ?? selectedVendor.endpoints?.length ?? '—'}</div>
            </div>
          </div>

          {/* Cipher Suite / Key Exchange details if available */}
          {(selectedVendor.cipherSuite || selectedVendor.keyAlgorithm) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem', padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
              {selectedVendor.cipherSuite && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginBottom: '0.2rem' }}>Cipher Suite</div>
                  <div style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.75rem', wordBreak: 'break-all' }}>{selectedVendor.cipherSuite}</div>
                </div>
              )}
              {selectedVendor.keyAlgorithm && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginBottom: '0.2rem' }}>Key Algorithm</div>
                  <div style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{selectedVendor.keyAlgorithm}</div>
                </div>
              )}
              {selectedVendor.certIssuer && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginBottom: '0.2rem' }}>Certificate Issuer</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{selectedVendor.certIssuer}</div>
                </div>
              )}
            </div>
          )}

          {/* Threat actors */}
          {selectedVendor.threatActors?.length > 0 && (
            <div style={{ marginBottom: '0.75rem', padding: '0.75rem', background: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px' }}>
              <div style={{ color: '#ef4444', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldAlert size={14} /> Known Threat Actors
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{selectedVendor.threatActors.join(', ')}</div>
            </div>
          )}

          {/* CNAME Chain */}
          {selectedVendor.cnameChain?.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>CNAME Chain</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', padding: '0.5rem', background: 'var(--bg-main)', borderRadius: '6px' }}>
                {selectedVendor.cnameChain.join(' → ')}
              </div>
            </div>
          )}

          {/* Deprecated features if any */}
          {selectedVendor.deprecatedFeatures?.length > 0 && (
            <div style={{ padding: '0.75rem', background: 'rgba(249, 115, 22, 0.08)', borderRadius: '8px' }}>
              <div style={{ color: '#f97316', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>Deprecated Features</div>
              {selectedVendor.deprecatedFeatures.map((f, i) => (
                <div key={i} style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', padding: '0.15rem 0' }}>{f}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Links */}
      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to={`/results/${scanId}`} style={{ padding: '0.75rem 1.5rem', color: 'var(--accent-cyan)', textDecoration: 'none', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '8px', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <ArrowLeft size={14} /> Results Dashboard
        </Link>
        <Link to={`/reports/${scanId}`} style={{ padding: '0.75rem 1.5rem', color: '#00ff94', textDecoration: 'none', border: '1px solid rgba(0, 255, 148, 0.3)', borderRadius: '8px', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <FileText size={14} /> Full Report
        </Link>
      </div>

      <div style={{ marginTop: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
        Vendors discovered via CNAME chain analysis, CT log search & DNS resolution
      </div>
    </div>
  );
}

const thStyle = {
  padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)',
  textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center', borderBottom: '1px solid var(--border-color)',
};

const tdStyle = {
  padding: '0.75rem 1rem', fontSize: '0.9rem',
};
