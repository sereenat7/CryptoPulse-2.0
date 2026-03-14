import { useParams, Link } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo } from 'react';
import { fetchTierConfig, getTierFromQms, getTierDisplay, getTierColor, getTierLabel } from '../tierConfig';
import {
  AlertTriangle, ArrowLeft, FileText, Network, Building2, CreditCard, Globe, Wrench, Lock, Radio, Cloud, Settings,
  Download, FileJson, Image as ImageIcon, ShieldAlert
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

/* ═══════ Neural Network Layer Configuration ═══════ */
const LAYER_CONFIG = {
  bank:    { layer: 0, label: 'ORIGIN' },
  cdn:     { layer: 1, label: 'INFRA' },
  hosting: { layer: 1, label: 'INFRA' },
  dns:     { layer: 1, label: 'INFRA' },
  payment: { layer: 2, label: 'SERVICES' },
  ca:      { layer: 2, label: 'SERVICES' },
  vendor:  { layer: 3, label: 'VENDORS' },
  unknown: { layer: 3, label: 'VENDORS' },
};

const LAYER_LABELS = ['ORIGIN', 'INFRASTRUCTURE', 'SERVICES', 'VENDORS', 'THREATS'];

function normalizeRole(role) {
  if (!role) return 'unknown';
  const r = role.toLowerCase();
  if (r.includes('bank') || r === 'origin') return 'bank';
  if (r.includes('pay') || r.includes('transaction')) return 'payment';
  if (r.includes('cdn') || r.includes('infrastructure') || r.includes('cloud')) return 'cdn';
  if (r.includes('certificate') || r.includes('ca') || r.includes('ssl')) return 'ca';
  if (r.includes('dns') || r.includes('domain')) return 'dns';
  if (r.includes('host') || r.includes('server')) return 'hosting';
  return ROLE_COLORS[r] ? r : 'vendor';
}

/* ═══════ Neural Network Layout Engine ═══════ */
function computeNeuralLayout(vendors, domain) {
  const PADDING = { left: 90, right: 90, top: 70, bottom: 50 };
  const VIEW_W = 1200, VIEW_H = 600;
  const usableW = VIEW_W - PADDING.left - PADDING.right;
  const usableH = VIEW_H - PADDING.top - PADDING.bottom;

  // Group vendors by layer
  const layers = {};
  vendors.forEach((v, idx) => {
    const role = normalizeRole(v.role);
    const layerNum = (LAYER_CONFIG[role] || LAYER_CONFIG.unknown).layer;
    if (!layers[layerNum]) layers[layerNum] = [];
    layers[layerNum].push({ ...v, _role: role, originalIndex: idx });
  });

  // Bank node (input layer)
  const bankNode = { x: PADDING.left + 30, y: VIEW_H / 2, isBank: true, domain };

  // Check for threat actors
  const hasThreatActors = vendors.some(v => v.threatActors?.length > 0);
  const totalColumns = 4 + (hasThreatActors ? 1 : 0); // bank + 3 vendor layers + optional threats
  const colSpacing = usableW / totalColumns;

  // Position vendors in columns
  const positioned = [];
  const layerKeys = Object.keys(layers).map(Number).filter(k => k > 0).sort();

  layerKeys.forEach(layerNum => {
    const nodesInLayer = layers[layerNum];
    const colX = PADDING.left + colSpacing * layerNum + colSpacing / 2;
    const nodeSpacing = usableH / (nodesInLayer.length + 1);

    nodesInLayer.forEach((node, i) => {
      positioned.push({
        ...node,
        x: colX,
        y: PADDING.top + nodeSpacing * (i + 1),
      });
    });
  });

  // Threat actor nodes (output layer)
  const threatNodes = [];
  if (hasThreatActors) {
    const uniqueThreats = [...new Set(vendors.flatMap(v => v.threatActors || []))];
    const threatColX = PADDING.left + colSpacing * (totalColumns - 1) + colSpacing / 2;
    const threatSpacing = usableH / (uniqueThreats.length + 1);
    uniqueThreats.forEach((name, i) => {
      threatNodes.push({
        name,
        x: threatColX,
        y: PADDING.top + threatSpacing * (i + 1),
        isThreat: true,
      });
    });
  }

  // Build connections
  const connections = [];
  positioned.forEach(node => {
    // Bank → vendor
    connections.push({ from: bankNode, to: node, qms: node.qms, role: node._role, targetIdx: node.originalIndex });
    // Vendor → threat actors
    if (node.threatActors?.length > 0) {
      node.threatActors.forEach(ta => {
        const tn = threatNodes.find(t => t.name === ta);
        if (tn) connections.push({ from: node, to: tn, qms: node.qms, isThreatLink: true, targetIdx: node.originalIndex });
      });
    }
  });

  // Column X positions for labels
  const labelPositions = [
    bankNode.x,
    ...layerKeys.map(k => PADDING.left + colSpacing * k + colSpacing / 2),
    ...(hasThreatActors ? [PADDING.left + colSpacing * (totalColumns - 1) + colSpacing / 2] : []),
  ];

  const activeLabels = ['ORIGIN', ...layerKeys.map(k => {
    const firstNode = layers[k]?.[0];
    return firstNode ? (LAYER_CONFIG[firstNode._role] || LAYER_CONFIG.unknown).label : 'LAYER';
  }), ...(hasThreatActors ? ['THREATS'] : [])];

  return { bankNode, positioned, threatNodes, connections, labelPositions, activeLabels, colSpacing, totalColumns };
}

/* ═══════ Main Component ═══════ */
export default function EcosystemGraph() {
  const { scanId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [viewMode, setViewMode] = useState('graph');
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

  const vendors = data?.vendors || [];
  const domain = data?.scanMeta?.domain || data?.domain || scanId;
  const ecosystemQms = data?.ecosystemQms ?? data?.bankQms ?? null;

  // Neural network layout (memoized)
  const layout = useMemo(() => {
    if (!vendors.length) return null;
    return computeNeuralLayout(vendors, domain);
  }, [vendors, domain]);

  // Export SVG
  const exportSvg = () => {
    if (!svgRef.current) return;
    const svgString = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neural-ecosystem-${domain}-${scanId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export JSON
  const exportJson = () => {
    const exportData = {
      domain, scanId, ecosystemQms, vendorCount: vendors.length,
      vendors: vendors.map(v => ({
        name: v.name, domain: v.domain, role: v.role, qms: v.qms,
        tlsVersion: v.tlsVersion, tier: v.tier, threatActors: v.threatActors, cnameChain: v.cnameChain,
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
        <div style={{ color: 'var(--text-secondary)' }}>Loading ecosystem neural map...</div>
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
        <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}>
          <ArrowLeft size={14} /> Run a new scan
        </Link>
      </div>
    );
  }

  const lowQmsVendors = vendors.filter(v => v.qms != null && v.qms < 50);
  const hasSystemicRisk = lowQmsVendors.length >= 2;
  const selectedVendor = selectedNode !== null ? vendors[selectedNode] : null;

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1200px' }}>
      <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem' }}>
        <ArrowLeft size={14} /> Back to results
      </Link>

      {/* Header */}
      <div className="cyber-hover" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <div>
          <h1 className="glow-hover" style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Network size={22} color="#a78bfa" /> Neural Ecosystem Map — {domain}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {vendors.length} vendor{vendors.length !== 1 ? 's' : ''} · Neural network topology · CNAME chains, CT logs & DNS
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button onClick={exportSvg} title="Export SVG"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem', background: 'var(--bg-surface)', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <ImageIcon size={13} /> SVG
          </button>
          <button onClick={exportJson} title="Export JSON"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem', background: 'var(--bg-surface)', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <FileJson size={13} /> JSON
          </button>
          <div style={{ width: '1px', background: 'var(--border-color)' }} />
          <button onClick={() => setViewMode('graph')}
            style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.85rem',
              background: viewMode === 'graph' ? 'rgba(0, 180, 255, 0.15)' : 'var(--bg-surface)', color: viewMode === 'graph' ? 'var(--accent-cyan)' : 'var(--text-secondary)' }}>
            Neural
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
        <div style={{ padding: '1rem 1.5rem', marginBottom: '2rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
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

      {/* ═══════ NEURAL NETWORK GRAPH VIEW ═══════ */}
      {viewMode === 'graph' && layout ? (
        <div style={{ position: 'relative', background: 'linear-gradient(135deg, #030508, #0a0e17, #030508)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', marginBottom: '2rem' }}>
          <svg ref={svgRef} width="100%" viewBox="0 0 1200 600" style={{ display: 'block' }}>
            <defs>
              {/* Dot grid pattern */}
              <pattern id="neuralGrid" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
                <circle cx="15" cy="15" r="0.7" fill="rgba(0, 180, 255, 0.1)" />
              </pattern>

              {/* Center bank glow */}
              <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(0, 180, 255, 0.25)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>

              {/* Per-role glow filters */}
              {Object.entries(ROLE_COLORS).map(([role, color]) => (
                <filter key={role} id={`glow-${role}`} x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
                  <feFlood floodColor={color} floodOpacity="0.55" result="flood" />
                  <feComposite in="flood" in2="blur" operator="in" result="coloredBlur" />
                  <feMerge>
                    <feMergeNode in="coloredBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              ))}

              {/* Threat glow */}
              <filter id="glow-threat" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
                <feFlood floodColor="#ef4444" floodOpacity="0.65" result="flood" />
                <feComposite in="flood" in2="blur" operator="in" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Connection gradients */}
              <linearGradient id="connHealthy" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#00b4ff" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#00ff94" stopOpacity="0.35" />
              </linearGradient>
              <linearGradient id="connRisk" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.7" />
              </linearGradient>
              <linearGradient id="connThreat" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#dc2626" stopOpacity="0.6" />
              </linearGradient>
            </defs>

            {/* ── Background Grid ── */}
            <rect width="1200" height="600" fill="url(#neuralGrid)" opacity="0.6" />

            {/* ── Layer Separators ── */}
            {layout.labelPositions.slice(1).map((xPos, i) => (
              <line key={`sep-${i}`} x1={xPos - layout.colSpacing / 2} y1={30} x2={xPos - layout.colSpacing / 2} y2={570}
                stroke="rgba(0, 180, 255, 0.06)" strokeWidth="1" strokeDasharray="4 8" />
            ))}

            {/* ── Layer Labels ── */}
            {layout.labelPositions.map((xPos, i) => (
              <text key={`lbl-${i}`} x={xPos} y={28} textAnchor="middle"
                fill="rgba(0, 180, 255, 0.25)" fontSize="8" fontFamily="var(--font-mono)" letterSpacing="0.15em">
                {layout.activeLabels[i] || ''}
              </text>
            ))}

            {/* ── Synaptic Connections ── */}
            {layout.connections.map((conn, i) => {
              const isRisk = conn.qms != null && conn.qms < 50;
              const isThreat = conn.isThreatLink;
              const isActive = selectedNode === null || selectedNode === conn.targetIdx;
              const isHovered = hoveredNode === conn.targetIdx;
              const thickness = isThreat ? 0.8 : Math.max(0.4, (conn.qms || 0) / 35);
              const opacity = isActive ? (isHovered ? 0.8 : (isRisk ? 0.5 : 0.3)) : 0.04;

              // Curved path (quadratic bezier for organic neural look)
              const midX = (conn.from.x + conn.to.x) / 2;
              const midY = (conn.from.y + conn.to.y) / 2;
              const curveOffset = (conn.from.y - conn.to.y) * 0.15;
              const pathD = `M ${conn.from.x} ${conn.from.y} Q ${midX} ${midY + curveOffset} ${conn.to.x} ${conn.to.y}`;

              const gradientId = isThreat ? 'connThreat' : (isRisk ? 'connRisk' : 'connHealthy');

              return (
                <g key={`conn-${i}`}>
                  {/* Base connection path */}
                  <path d={pathD} fill="none"
                    stroke={`url(#${gradientId})`}
                    strokeWidth={thickness}
                    strokeOpacity={opacity}
                    strokeDasharray={isRisk ? '6 4' : 'none'}
                    style={isHovered ? { animation: 'connectionActivate 1.5s ease-in-out infinite' } : {}}
                  />

                  {/* Flowing particle */}
                  {isActive && opacity > 0.05 && (
                    <circle r={isThreat ? 1.5 : 2} fill={isThreat ? '#ef4444' : (isRisk ? '#f59e0b' : '#00b4ff')}
                      opacity="0.8" filter={isThreat ? 'url(#glow-threat)' : `url(#glow-bank)`}>
                      <animateMotion dur={`${2.5 + (i % 4) * 0.7}s`} repeatCount="indefinite" path={pathD} />
                    </circle>
                  )}

                  {/* Second particle for high-QMS connections */}
                  {isActive && opacity > 0.05 && !isThreat && conn.qms > 60 && (
                    <circle r={1.5} fill="#00ff94" opacity="0.5">
                      <animateMotion dur={`${3.5 + (i % 3) * 0.5}s`} repeatCount="indefinite" path={pathD}
                        begin={`${1.2 + (i % 5) * 0.3}s`} />
                    </circle>
                  )}
                </g>
              );
            })}

            {/* ── Bank Node (Input Layer) ── */}
            <g>
              {/* Outer halo */}
              <circle cx={layout.bankNode.x} cy={layout.bankNode.y} r={58}
                fill="none" stroke="#00b4ff" strokeWidth="0.5" opacity="0.2"
                style={{ animation: 'neuralPulse 4s ease-in-out infinite', transformOrigin: `${layout.bankNode.x}px ${layout.bankNode.y}px` }} />
              <circle cx={layout.bankNode.x} cy={layout.bankNode.y} r={50}
                fill="url(#centerGlow)" stroke="#00b4ff" strokeWidth="2"
                filter="url(#glow-bank)" />
              {/* Hexagonal accent dots */}
              {[0, 1, 2, 3, 4, 5].map(j => {
                const angle = (Math.PI / 3) * j;
                return (
                  <circle key={`hex-${j}`}
                    cx={layout.bankNode.x + 20 * Math.cos(angle)}
                    cy={layout.bankNode.y + 20 * Math.sin(angle)}
                    r="1.5" fill="#00b4ff" opacity="0.35" />
                );
              })}
              <text x={layout.bankNode.x} y={layout.bankNode.y + 4} textAnchor="middle"
                fill="#00b4ff" fontSize="10" fontWeight="700" fontFamily="var(--font-mono)">
                {domain.length > 14 ? domain.slice(0, 12) + '..' : domain}
              </text>
              <text x={layout.bankNode.x} y={layout.bankNode.y + 18} textAnchor="middle"
                fill="rgba(0, 180, 255, 0.4)" fontSize="7" fontFamily="var(--font-mono)" letterSpacing="0.15em">
                ORIGIN
              </text>
            </g>

            {/* ── Vendor Nodes (Hidden Layers) ── */}
            {layout.positioned.map((node, i) => {
              const role = node._role || 'unknown';
              const color = ROLE_COLORS[role] || ROLE_COLORS.unknown;
              const isSelected = selectedNode === node.originalIndex;
              const isHovered = hoveredNode === node.originalIndex;
              const isAtRisk = node.qms != null && node.qms < 50;
              const qmsNorm = Math.max(0, Math.min(1, (node.qms || 0) / 100));
              const nodeR = isSelected ? 26 : 20;

              return (
                <g key={`node-${i}`} style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedNode(isSelected ? null : node.originalIndex)}
                  onMouseEnter={() => setHoveredNode(node.originalIndex)}
                  onMouseLeave={() => setHoveredNode(null)}>

                  {/* At-risk pulse ring */}
                  {isAtRisk && (
                    <circle cx={node.x} cy={node.y} r={nodeR + 6}
                      fill="none" stroke="#ef4444" strokeWidth="1.5"
                      style={{
                        animation: 'neuralPulseRing 2.5s ease-out infinite',
                        transformOrigin: `${node.x}px ${node.y}px`,
                      }} />
                  )}

                  {/* Selection ripple rings */}
                  {isSelected && (
                    <>
                      <circle cx={node.x} cy={node.y} r={nodeR + 4}
                        fill="none" stroke={color} strokeWidth="0.8"
                        style={{ animation: 'rippleExpand 2s ease-out infinite', transformOrigin: `${node.x}px ${node.y}px` }} />
                      <circle cx={node.x} cy={node.y} r={nodeR + 4}
                        fill="none" stroke={color} strokeWidth="0.5"
                        style={{ animation: 'rippleExpand 2s ease-out infinite 0.7s', transformOrigin: `${node.x}px ${node.y}px` }} />
                    </>
                  )}

                  {/* Glow background */}
                  <circle cx={node.x} cy={node.y} r={nodeR + 5}
                    fill={`${color}08`} stroke="none"
                    filter={isSelected || isHovered ? `url(#glow-${role})` : 'none'}
                    style={{
                      animation: `neuralPulse ${3 + (i % 3)}s ease-in-out infinite`,
                      transformOrigin: `${node.x}px ${node.y}px`,
                    }} />

                  {/* Main node circle */}
                  <circle cx={node.x} cy={node.y} r={nodeR}
                    fill={`${color}${Math.round(15 + qmsNorm * 30).toString(16).padStart(2, '0')}`}
                    stroke={color}
                    strokeWidth={isSelected ? 2.5 : (isHovered ? 2 : 1.2)}
                    strokeOpacity={selectedNode === null || isSelected || isHovered ? 1 : 0.4}
                    filter={`url(#glow-${role})`} />

                  {/* QMS arc indicator (circular progress) */}
                  {node.qms != null && (
                    <circle cx={node.x} cy={node.y} r={nodeR - 4}
                      fill="none" stroke={color} strokeWidth="1.5"
                      strokeDasharray={`${(2 * Math.PI * (nodeR - 4) * qmsNorm).toFixed(1)} ${(2 * Math.PI * (nodeR - 4)).toFixed(1)}`}
                      strokeLinecap="round"
                      transform={`rotate(-90 ${node.x} ${node.y})`}
                      opacity="0.55" />
                  )}

                  {/* Node label */}
                  <text x={node.x} y={node.y + nodeR + 14} textAnchor="middle"
                    fill={color} fontSize="8" fontWeight="600" fontFamily="var(--font-mono)">
                    {(node.name || node.domain || 'Unknown').length > 14
                      ? (node.name || node.domain || 'Unknown').slice(0, 12) + '..'
                      : node.name || node.domain || 'Unknown'}
                  </text>

                  {/* QMS badge */}
                  {node.qms != null && (
                    <g>
                      <rect x={node.x + nodeR - 2} y={node.y - nodeR - 5}
                        width="22" height="13" rx="3"
                        fill={`${getTierColor(node.qms)}18`}
                        stroke={getTierColor(node.qms)} strokeWidth="0.5" />
                      <text x={node.x + nodeR + 9} y={node.y - nodeR + 5}
                        textAnchor="middle" fill={getTierColor(node.qms)}
                        fontSize="8" fontWeight="700" fontFamily="var(--font-mono)">
                        {node.qms}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* ── Threat Actor Nodes (Output Layer) ── */}
            {layout.threatNodes.map((threat, i) => (
              <g key={`threat-${i}`}>
                {/* Pulsing diamond */}
                <rect x={threat.x - 14} y={threat.y - 14} width={28} height={28}
                  fill="rgba(239, 68, 68, 0.08)" stroke="#ef4444" strokeWidth="1.5"
                  rx="2"
                  transform={`rotate(45 ${threat.x} ${threat.y})`}
                  filter="url(#glow-threat)"
                  style={{
                    animation: 'neuralPulse 2s ease-in-out infinite',
                    transformOrigin: `${threat.x}px ${threat.y}px`,
                  }} />
                <text x={threat.x} y={threat.y + 4} textAnchor="middle"
                  fill="#ef4444" fontSize="10" fontWeight="800" fontFamily="var(--font-mono)">
                  !
                </text>
                <text x={threat.x} y={threat.y + 28} textAnchor="middle"
                  fill="#ef4444" fontSize="7" fontWeight="600" fontFamily="var(--font-mono)">
                  {threat.name.length > 16 ? threat.name.slice(0, 14) + '..' : threat.name}
                </text>
              </g>
            ))}
          </svg>

          {/* Legend */}
          <div style={{ padding: '0.75rem 1.5rem', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center', background: 'rgba(3, 5, 8, 0.6)' }}>
            {Object.entries(ROLE_COLORS).filter(([r]) => vendors.some(v => normalizeRole(v.role) === r)).map(([role, color]) => (
              <span key={role} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, display: 'inline-block', boxShadow: `0 0 6px ${color}60` }} />
                {role.charAt(0).toUpperCase() + role.slice(1)}
              </span>
            ))}
            {layout.threatNodes.length > 0 && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: '#ef4444', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '8px', height: '8px', background: '#ef4444', display: 'inline-block', transform: 'rotate(45deg)', boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)' }} />
                Threat Actor
              </span>
            )}
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              <span style={{ width: '14px', borderBottom: '2px dashed #ef4444', display: 'inline-block' }} />
              At-Risk
            </span>
          </div>
        </div>
      ) : viewMode === 'list' ? (
        /* ═══════ LIST VIEW ═══════ */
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
                      {(() => { const RoleIcon = ROLE_ICONS[normalizeRole(role)] || ROLE_ICONS.unknown; return <RoleIcon size={14} color={ROLE_COLORS[normalizeRole(role)]} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />; })()}
                      <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{v.name || 'Unknown'}</span>
                      {v.domain && <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginLeft: '1.75rem' }}>{v.domain}</div>}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ color: ROLE_COLORS[normalizeRole(role)], fontSize: '0.8rem' }}>{role}</span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ fontWeight: 700, color: getTierColor(v.qms) }}>{v.qms ?? '—'}</span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {v.tlsVersion || '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '10px', color: getTierColor(v.qms), background: `${getTierColor(v.qms)}18` }}>
                        {v.tier || (v.qms != null ? getTierLabel(v.qms) : '—')}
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
      ) : null}

      {/* ═══════ Enhanced Vendor Detail Panel ═══════ */}
      {selectedVendor && (
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ color: 'var(--text-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {(() => { const r = normalizeRole(selectedVendor.role); const RoleIcon = ROLE_ICONS[r] || ROLE_ICONS.unknown; return <RoleIcon size={18} color={ROLE_COLORS[r]} />; })()}
              {selectedVendor.name || 'Unknown Vendor'}
            </h3>
            <button onClick={() => setSelectedNode(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Domain</div>
              <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>{selectedVendor.domain || '—'}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Role</div>
              <div style={{ color: ROLE_COLORS[normalizeRole(selectedVendor.role)], fontWeight: 500 }}>{selectedVendor.role || 'unknown'}</div>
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
              <div style={{ color: 'var(--text-primary)' }}>{selectedVendor.endpoint_count ?? '—'}</div>
            </div>
          </div>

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

          {selectedVendor.threatActors?.length > 0 && (
            <div style={{ marginBottom: '0.75rem', padding: '0.75rem', background: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px' }}>
              <div style={{ color: '#ef4444', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldAlert size={14} /> Known Threat Actors
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{selectedVendor.threatActors.join(', ')}</div>
            </div>
          )}

          {selectedVendor.cnameChain?.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>CNAME Chain</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', padding: '0.5rem', background: 'var(--bg-main)', borderRadius: '6px' }}>
                {selectedVendor.cnameChain.join(' → ')}
              </div>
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

      <div style={{ marginTop: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
        Neural topology generated from CNAME chain analysis, CT log search & DNS resolution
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
