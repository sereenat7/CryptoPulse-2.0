import { useParams, Link } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { fetchTierConfig, getTierColor, getTierLabel } from '../tierConfig';
import {
  AlertTriangle, ArrowLeft, FileText, Network, Building2, CreditCard, Globe, Wrench, Lock, Radio, Cloud, Settings,
  Download, FileJson, Image as ImageIcon, ShieldAlert, Shield, Eye, Info, ExternalLink, Filter
} from 'lucide-react';
import { API_BASE } from '../config';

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

/* QMS Tier Legend Data */
const QMS_TIERS = [
  { min: 80, max: 100, label: 'Migration-Ready', color: '#22c55e' },
  { min: 60, max: 79, label: 'Migration-Possible', color: '#d97706' },
  { min: 40, max: 59, label: 'Migration-Challenging', color: '#ea580c' },
  { min: 20, max: 39, label: 'Migration-At-Risk', color: '#dc2626' },
  { min: 0, max: 19, label: 'Critical', color: '#b91c1c' },
];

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

/* ═══════ Remediation Priority Calculator ═══════ */
function getRemediationPriority(vendor, sharedCount) {
  const qms = vendor.qms ?? 100;
  const hasThreat = (vendor.threatActors?.length || 0) > 0;
  const isWeakTLS = vendor.tlsVersion && (vendor.tlsVersion.includes('1.0') || vendor.tlsVersion.includes('1.1'));
  const isWeakKey = vendor.keyAlgorithm && (vendor.keyAlgorithm.includes('RSA') && !vendor.keyAlgorithm.includes('4096'));

  let score = 0;
  if (qms < 20) score += 40;
  else if (qms < 40) score += 30;
  else if (qms < 60) score += 20;
  else if (qms < 80) score += 10;
  if (hasThreat) score += 25;
  if (isWeakTLS) score += 15;
  if (isWeakKey) score += 10;
  if (sharedCount > 3) score += 15;
  else if (sharedCount > 1) score += 8;

  if (score >= 60) return { level: 'CRITICAL', color: '#b91c1c', label: 'P0 - Immediate' };
  if (score >= 40) return { level: 'HIGH', color: '#dc2626', label: 'P1 - Urgent' };
  if (score >= 25) return { level: 'MEDIUM', color: '#ea580c', label: 'P2 - Planned' };
  if (score >= 10) return { level: 'LOW', color: '#d97706', label: 'P3 - Monitor' };
  return { level: 'MINIMAL', color: '#22c55e', label: 'P4 - Acceptable' };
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
  const totalColumns = 4 + (hasThreatActors ? 1 : 0);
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
    connections.push({ from: bankNode, to: node, qms: node.qms, role: node._role, targetIdx: node.originalIndex });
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

/* ═══════ Weakest Link Path Finder ═══════ */
function findWeakestPath(vendors, layout) {
  if (!layout || !layout.positioned.length) return null;

  // Find vendor with lowest QMS that also has threat actors or lowest QMS overall
  let weakest = null;
  let weakestQms = Infinity;

  layout.positioned.forEach(node => {
    const qms = node.qms ?? 100;
    if (qms < weakestQms) {
      weakestQms = qms;
      weakest = node;
    }
  });

  if (!weakest || weakestQms >= 60) return null;

  // Build the path: bank -> weakest vendor -> threat (if exists)
  const path = [layout.bankNode, weakest];
  const threatLink = layout.threatNodes.find(t =>
    weakest.threatActors?.includes(t.name)
  );
  if (threatLink) path.push(threatLink);

  return { path, weakest, qms: weakestQms };
}

/* ═══════ Vendor Domain Frequency (Systemic Risk) ═══════ */
function computeVendorSharedCounts(vendors) {
  // Count how many times each vendor domain appears (simulating cross-bank sharing)
  const domainCounts = {};
  vendors.forEach(v => {
    const key = (v.name || v.domain || '').toLowerCase();
    if (key) {
      domainCounts[key] = (domainCounts[key] || 0) + 1;
    }
  });
  // Also use sharedBankCount from API if available
  const counts = {};
  vendors.forEach((v, i) => {
    const key = (v.name || v.domain || '').toLowerCase();
    counts[i] = v.sharedBankCount ?? domainCounts[key] ?? 1;
  });
  return counts;
}

/* ═══════ CSS Keyframes (injected once) ═══════ */
const KEYFRAMES_ID = 'ecosystem-graph-keyframes';
function injectKeyframes() {
  if (document.getElementById(KEYFRAMES_ID)) return;
  const style = document.createElement('style');
  style.id = KEYFRAMES_ID;
  style.textContent = `
    @keyframes neuralPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.06); opacity: 0.8; }
    }
    @keyframes neuralPulseRing {
      0% { transform: scale(0.8); opacity: 0.7; }
      100% { transform: scale(1.5); opacity: 0; }
    }
    @keyframes rippleExpand {
      0% { transform: scale(0.9); opacity: 0.8; }
      100% { transform: scale(1.8); opacity: 0; }
    }
    @keyframes connectionActivate {
      0%, 100% { stroke-opacity: 0.3; }
      50% { stroke-opacity: 0.9; }
    }
    @keyframes pulseCritical {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.12); opacity: 0.7; }
    }
    @keyframes pulseHigh {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.08); opacity: 0.8; }
    }
    @keyframes weakPathGlow {
      0%, 100% { stroke-opacity: 0.3; stroke-width: 2; }
      50% { stroke-opacity: 0.9; stroke-width: 4; }
    }
    @keyframes statPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.2); }
      50% { box-shadow: 0 0 15px 3px rgba(239, 68, 68, 0.15); }
    }
  `;
  document.head.appendChild(style);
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
  const [showWeakestPath, setShowWeakestPath] = useState(true);
  const [filterRole, setFilterRole] = useState('all');
  const svgRef = useRef(null);

  useEffect(() => { injectKeyframes(); }, []);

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
      } catch {
        setError('Could not connect to backend server.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    fetchTierConfig();
  }, [scanId]);

  const vendors = useMemo(() => data?.vendors || [], [data]);
  const domain = data?.scanMeta?.domain || data?.domain || scanId;
  const ecosystemQms = data?.ecosystemQms ?? data?.bankQms ?? null;

  // Shared counts for systemic risk
  const sharedCounts = useMemo(() => computeVendorSharedCounts(vendors), [vendors]);

  // Neural network layout (memoized)
  const layout = useMemo(() => {
    if (!vendors.length) return null;
    return computeNeuralLayout(vendors, domain);
  }, [vendors, domain]);

  // Weakest link path
  const weakestPath = useMemo(() => {
    if (!layout) return null;
    return findWeakestPath(vendors, layout);
  }, [vendors, layout]);

  // Summary stats
  const summaryStats = useMemo(() => {
    const total = vendors.length;
    const critical = vendors.filter(v => v.qms != null && v.qms < 40).length;
    const qmsValues = vendors.filter(v => v.qms != null).map(v => v.qms);
    const avgQms = qmsValues.length > 0 ? Math.round(qmsValues.reduce((a, b) => a + b, 0) / qmsValues.length) : null;
    const systemicVendors = Object.entries(sharedCounts).filter(([, c]) => c > 1).length;
    return { total, critical, avgQms, systemicVendors };
  }, [vendors, sharedCounts]);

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

  // Export JSON (CBOM-compatible)
  const exportJson = useCallback(() => {
    const cbomData = {
      bomFormat: 'CryptoBOM',
      specVersion: '1.0',
      serialNumber: `urn:uuid:${scanId}`,
      version: 1,
      metadata: {
        timestamp: new Date().toISOString(),
        tool: { vendor: 'CryptoPulse', name: 'Ecosystem Scanner', version: '2.0' },
        component: { type: 'application', name: domain, 'bom-ref': `pkg:domain/${domain}` },
      },
      domain,
      scanId,
      ecosystemQms,
      summary: {
        totalVendors: vendors.length,
        criticalVendors: summaryStats.critical,
        averageQms: summaryStats.avgQms,
        systemicRiskVendors: summaryStats.systemicVendors,
      },
      weakestLink: weakestPath ? {
        vendor: weakestPath.weakest.name || weakestPath.weakest.domain,
        qms: weakestPath.qms,
        path: weakestPath.path.map(p => p.name || p.domain || 'origin'),
      } : null,
      components: vendors.map((v, i) => ({
        type: 'cryptographic-asset',
        name: v.name || v.domain || 'Unknown',
        'bom-ref': `pkg:vendor/${(v.domain || v.name || 'unknown').replace(/[^a-zA-Z0-9.-]/g, '_')}`,
        properties: {
          domain: v.domain,
          role: v.role,
          qms: v.qms,
          tier: v.tier || (v.qms != null ? getTierLabel(v.qms) : null),
          tlsVersion: v.tlsVersion,
          keyAlgorithm: v.keyAlgorithm,
          cipherSuite: v.cipherSuite,
          certIssuer: v.certIssuer,
          sharedBankCount: sharedCounts[i] || 1,
          remediationPriority: getRemediationPriority(v, sharedCounts[i] || 1).label,
          threatActors: v.threatActors || [],
          cnameChain: v.cnameChain || [],
        },
      })),
      dependencies: vendors.map(v => ({
        ref: `pkg:domain/${domain}`,
        dependsOn: [`pkg:vendor/${(v.domain || v.name || 'unknown').replace(/[^a-zA-Z0-9.-]/g, '_')}`],
      })),
    };
    const blob = new Blob([JSON.stringify(cbomData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cbom-ecosystem-${domain}-${scanId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [vendors, domain, scanId, ecosystemQms, summaryStats, weakestPath, sharedCounts]);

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

  // Filtered vendors for list view
  const filteredVendors = filterRole === 'all' ? vendors : vendors.filter(v => normalizeRole(v.role) === filterRole);
  const activeRoles = [...new Set(vendors.map(v => normalizeRole(v.role)))];

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1200px' }}>
      <Link to={`/results/${scanId}`} style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem' }}>
        <ArrowLeft size={14} /> Back to results
      </Link>

      {/* ═══════ SUMMARY STATS BAR ═══════ */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.5rem',
      }}>
        <div style={{
          background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.08), rgba(0, 180, 255, 0.02))',
          border: '1px solid rgba(0, 180, 255, 0.2)', borderRadius: '10px', padding: '1rem 1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
        }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(0, 180, 255, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Network size={20} color="#00b4ff" />
          </div>
          <div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#00b4ff', lineHeight: 1 }}>{summaryStats.total}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Vendors</div>
          </div>
        </div>

        <div style={{
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08), rgba(239, 68, 68, 0.02))',
          border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '10px', padding: '1rem 1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
          animation: summaryStats.critical > 0 ? 'statPulse 2s ease-in-out infinite' : 'none',
        }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={20} color="#ef4444" />
          </div>
          <div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#ef4444', lineHeight: 1 }}>{summaryStats.critical}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Critical Vendors</div>
          </div>
        </div>

        <div style={{
          background: 'linear-gradient(135deg, rgba(167, 139, 250, 0.08), rgba(167, 139, 250, 0.02))',
          border: '1px solid rgba(167, 139, 250, 0.2)', borderRadius: '10px', padding: '1rem 1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
        }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(167, 139, 250, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Shield size={20} color="#a78bfa" />
          </div>
          <div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: summaryStats.avgQms != null ? getTierColor(summaryStats.avgQms) : '#6b7280', lineHeight: 1 }}>
              {summaryStats.avgQms ?? '--'}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Avg Vendor QMS</div>
          </div>
        </div>

        <div style={{
          background: 'linear-gradient(135deg, rgba(249, 115, 22, 0.08), rgba(249, 115, 22, 0.02))',
          border: '1px solid rgba(249, 115, 22, 0.2)', borderRadius: '10px', padding: '1rem 1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
        }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(249, 115, 22, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Eye size={20} color="#f97316" />
          </div>
          <div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f97316', lineHeight: 1 }}>{summaryStats.systemicVendors}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Systemic Risk</div>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="cyber-hover" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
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
          <button onClick={exportJson} title="Export CBOM JSON"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid rgba(0, 255, 148, 0.3)', cursor: 'pointer', fontSize: '0.8rem', background: 'rgba(0, 255, 148, 0.06)', color: '#00ff94', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <FileJson size={13} /> CBOM
          </button>
          <div style={{ width: '1px', background: 'var(--border-color)' }} />
          <button onClick={() => setShowWeakestPath(p => !p)} title="Toggle weakest path"
            style={{ padding: '0.5rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.8rem',
              background: showWeakestPath ? 'rgba(239, 68, 68, 0.12)' : 'var(--bg-surface)', color: showWeakestPath ? '#ef4444' : 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <ShieldAlert size={13} /> Threat Path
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
        <div style={{ padding: '1rem 1.5rem', marginBottom: '1.5rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <AlertTriangle size={24} color="#ef4444" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: '0.25rem' }}>SYSTEMIC RISK DETECTED</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              {lowQmsVendors.length} vendors have QMS below 50. A compromise in any shared vendor affects all connected banks.
              {weakestPath && (
                <span style={{ color: '#ef4444', fontWeight: 500 }}>
                  {' '}Weakest link: {weakestPath.weakest.name || weakestPath.weakest.domain} (QMS: {weakestPath.qms})
                </span>
              )}
            </div>
          </div>
          {weakestPath && (
            <div style={{ textAlign: 'center', padding: '0.5rem 1rem', background: 'rgba(239, 68, 68, 0.15)', borderRadius: '8px', minWidth: '90px' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#ef4444' }}>{weakestPath.qms}</div>
              <div style={{ fontSize: '0.65rem', color: 'rgba(239, 68, 68, 0.7)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Weakest QMS</div>
            </div>
          )}
        </div>
      )}

      {/* ═══════ NEURAL NETWORK GRAPH VIEW ═══════ */}
      {viewMode === 'graph' && layout ? (
        <div style={{ position: 'relative', background: '#ffffff', border: '3px solid #000000', borderRadius: '12px', overflow: 'hidden', marginBottom: '2rem', boxShadow: '6px 6px 0 #000000' }}>
          <svg ref={svgRef} width="100%" viewBox="0 0 1200 600" style={{ display: 'block' }}>
            <defs>
              {/* Dot grid pattern */}
              <pattern id="neuralGrid" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
                <circle cx="15" cy="15" r="0.7" fill="#e5e7eb" />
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

              {/* Weakest path glow */}
              <filter id="glow-weakpath" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
                <feFlood floodColor="#ef4444" floodOpacity="0.8" result="flood" />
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
              <linearGradient id="connWeakest" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.8" />
                <stop offset="50%" stopColor="#ff0040" stopOpacity="1" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.8" />
              </linearGradient>
            </defs>

            {/* ── Background Grid ── */}
            <rect width="1200" height="600" fill="#ffffff" />
            <rect width="1200" height="600" fill="url(#neuralGrid)" opacity="0.5" />

            {/* ── Layer Separators ── */}
            {layout.labelPositions.slice(1).map((xPos, i) => (
              <line key={`sep-${i}`} x1={xPos - layout.colSpacing / 2} y1={30} x2={xPos - layout.colSpacing / 2} y2={570}
                stroke="rgba(0, 180, 255, 0.06)" strokeWidth="1" strokeDasharray="4 8" />
            ))}

            {/* ── Layer Labels ── */}
            {layout.labelPositions.map((xPos, i) => (
              <text key={`lbl-${i}`} x={xPos} y={30} textAnchor="middle"
                fill="#000000" fontSize="12" fontWeight="800" fontFamily="var(--font-mono)" letterSpacing="0.08em">
                {layout.activeLabels[i] || ''}
              </text>
            ))}

            {/* ── Weakest Path Highlight (rendered below normal connections) ── */}
            {showWeakestPath && weakestPath && weakestPath.path.length >= 2 && (
              <g>
                {weakestPath.path.slice(0, -1).map((node, pi) => {
                  const next = weakestPath.path[pi + 1];
                  const midX = (node.x + next.x) / 2;
                  const midY = (node.y + next.y) / 2;
                  const curveOffset = (node.y - next.y) * 0.15;
                  const pathD = `M ${node.x} ${node.y} Q ${midX} ${midY + curveOffset} ${next.x} ${next.y}`;
                  return (
                    <g key={`weakpath-${pi}`}>
                      {/* Wide glow behind */}
                      <path d={pathD} fill="none" stroke="#ef4444" strokeWidth="8" strokeOpacity="0.08"
                        filter="url(#glow-weakpath)" />
                      {/* Main highlighted path */}
                      <path d={pathD} fill="none" stroke="url(#connWeakest)" strokeWidth="3"
                        strokeDasharray="8 4"
                        style={{ animation: 'weakPathGlow 1.5s ease-in-out infinite' }} />
                      {/* Fast-moving red particle */}
                      <circle r={3} fill="#ff0040" opacity="0.9" filter="url(#glow-threat)">
                        <animateMotion dur="1.5s" repeatCount="indefinite" path={pathD} />
                      </circle>
                      <circle r={2} fill="#ff4466" opacity="0.6">
                        <animateMotion dur="1.5s" repeatCount="indefinite" path={pathD} begin="0.75s" />
                      </circle>
                    </g>
                  );
                })}
                {/* "WEAKEST LINK" label on the path midpoint */}
                {(() => {
                  const w = weakestPath.weakest;
                  return (
                    <g>
                      <rect x={w.x - 42} y={w.y - 42} width="84" height="14" rx="3"
                        fill="rgba(239, 68, 68, 0.2)" stroke="#ef4444" strokeWidth="0.5" />
                      <text x={w.x} y={w.y - 33} textAnchor="middle" fill="#ef4444"
                        fontSize="7" fontWeight="700" fontFamily="var(--font-mono)" letterSpacing="0.1em">
                        WEAKEST LINK
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* ── Synaptic Connections ── */}
            {layout.connections.map((conn, i) => {
              const isRisk = conn.qms != null && conn.qms < 50;
              const isThreat = conn.isThreatLink;
              const isActive = selectedNode === null || selectedNode === conn.targetIdx;
              const isHovered = hoveredNode === conn.targetIdx;
              const thickness = isThreat ? 0.8 : Math.max(0.4, (conn.qms || 0) / 35);
              const opacity = isActive ? (isHovered ? 0.8 : (isRisk ? 0.5 : 0.3)) : 0.04;

              const midX = (conn.from.x + conn.to.x) / 2;
              const midY = (conn.from.y + conn.to.y) / 2;
              const curveOffset = (conn.from.y - conn.to.y) * 0.15;
              const pathD = `M ${conn.from.x} ${conn.from.y} Q ${midX} ${midY + curveOffset} ${conn.to.x} ${conn.to.y}`;

              const gradientId = isThreat ? 'connThreat' : (isRisk ? 'connRisk' : 'connHealthy');

              return (
                <g key={`conn-${i}`}>
                  <path d={pathD} fill="none"
                    stroke={`url(#${gradientId})`}
                    strokeWidth={thickness}
                    strokeOpacity={opacity}
                    strokeDasharray={isRisk ? '6 4' : 'none'}
                    style={isHovered ? { animation: 'connectionActivate 1.5s ease-in-out infinite' } : {}}
                  />

                  {isActive && opacity > 0.05 && (
                    <circle r={isThreat ? 1.5 : 2} fill={isThreat ? '#ef4444' : (isRisk ? '#f59e0b' : '#00b4ff')}
                      opacity="0.8" filter={isThreat ? 'url(#glow-threat)' : 'url(#glow-bank)'}>
                      <animateMotion dur={`${2.5 + (i % 4) * 0.7}s`} repeatCount="indefinite" path={pathD} />
                    </circle>
                  )}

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
              <circle cx={layout.bankNode.x} cy={layout.bankNode.y} r={58}
                fill="none" stroke="#00b4ff" strokeWidth="0.5" opacity="0.2"
                style={{ animation: 'neuralPulse 4s ease-in-out infinite', transformOrigin: `${layout.bankNode.x}px ${layout.bankNode.y}px` }} />
              <circle cx={layout.bankNode.x} cy={layout.bankNode.y} r={50}
                fill="url(#centerGlow)" stroke="#00b4ff" strokeWidth="2"
                filter="url(#glow-bank)" />
              {[0, 1, 2, 3, 4, 5].map(j => {
                const angle = (Math.PI / 3) * j;
                return (
                  <circle key={`hex-${j}`}
                    cx={layout.bankNode.x + 20 * Math.cos(angle)}
                    cy={layout.bankNode.y + 20 * Math.sin(angle)}
                    r="1.5" fill="#00b4ff" opacity="0.35" />
                );
              })}
              <text x={layout.bankNode.x} y={layout.bankNode.y + 6} textAnchor="middle"
                fill="#000000" fontSize="14" fontWeight="800" fontFamily="var(--font-mono)">
                {domain.length > 18 ? domain.slice(0, 16) + '..' : domain}
              </text>
              <text x={layout.bankNode.x} y={layout.bankNode.y + 22} textAnchor="middle"
                fill="#000000" fontSize="10" fontWeight="700" fontFamily="var(--font-mono)" letterSpacing="0.12em">
                ORIGIN
              </text>
            </g>

            {/* ── Vendor Nodes (Hidden Layers) ── */}
            {layout.positioned.map((node, i) => {
              const role = node._role || 'unknown';
              const isInferred = !!node.inferred;
              const color = isInferred ? '#94a3b8' : (ROLE_COLORS[role] || ROLE_COLORS.unknown);
              const isSelected = selectedNode === node.originalIndex;
              const isHovered = hoveredNode === node.originalIndex;
              const isAtRisk = node.qms != null && node.qms < 50;
              const isCritical = node.qms != null && node.qms < 20;
              const qmsNorm = Math.max(0, Math.min(1, (node.qms || 0) / 100));
               const nodeR = isSelected ? 30 : 24;
              const shared = sharedCounts[node.originalIndex] || 1;
              const isSystemic = shared > 1;

              // Pulse speed based on risk: critical=1.2s, at-risk=2s, normal=3-5s
              const pulseSpeed = isCritical ? 1.2 : (isAtRisk ? 2 : (3 + (i % 3)));
              const pulseAnim = isCritical ? 'pulseCritical' : (isAtRisk ? 'pulseHigh' : 'neuralPulse');

              return (
                <g key={`node-${i}`} style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedNode(isSelected ? null : node.originalIndex)}
                  onMouseEnter={() => setHoveredNode(node.originalIndex)}
                  onMouseLeave={() => setHoveredNode(null)}>

                  {/* Systemic risk outer ring (vendors shared across banks) */}
                  {isSystemic && (
                    <circle cx={node.x} cy={node.y} r={nodeR + 10}
                      fill="none" stroke="#f97316" strokeWidth="0.8" strokeDasharray="3 3"
                      opacity="0.5"
                      style={{
                        animation: `neuralPulse 3s ease-in-out infinite`,
                        transformOrigin: `${node.x}px ${node.y}px`,
                      }} />
                  )}

                  {/* At-risk pulse ring - speed varies by severity */}
                  {isAtRisk && (
                    <circle cx={node.x} cy={node.y} r={nodeR + 6}
                      fill="none" stroke="#ef4444" strokeWidth="1.5"
                      style={{
                        animation: `neuralPulseRing ${isCritical ? '1.5s' : '2.5s'} ease-out infinite`,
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

                  {/* Glow background with risk-aware pulsation */}
                  <circle cx={node.x} cy={node.y} r={nodeR + 5}
                    fill={`${color}08`} stroke="none"
                    filter={isSelected || isHovered ? `url(#glow-${role})` : 'none'}
                    style={{
                      animation: `${pulseAnim} ${pulseSpeed}s ease-in-out infinite`,
                      transformOrigin: `${node.x}px ${node.y}px`,
                    }} />

                  {/* Main node circle */}
                  <circle cx={node.x} cy={node.y} r={nodeR}
                    fill={isInferred ? 'rgba(148,163,184,0.1)' : `${color}33`}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : (isHovered ? 2.5 : 2)}
                    strokeDasharray={isInferred ? '5 3' : 'none'}
                    filter={isInferred ? 'none' : `url(#glow-${role})`}
                    style={{
                      animation: isInferred ? 'none' : `${pulseAnim} ${pulseSpeed}s ease-in-out infinite`,
                      transformOrigin: `${node.x}px ${node.y}px`,
                    }} />

                  {/* QMS arc indicator */}
                  {node.qms != null && (
                    <circle cx={node.x} cy={node.y} r={nodeR - 4}
                      fill="none" stroke={getTierColor(node.qms)} strokeWidth="1.5"
                      strokeDasharray={`${(2 * Math.PI * (nodeR - 4) * qmsNorm).toFixed(1)} ${(2 * Math.PI * (nodeR - 4)).toFixed(1)}`}
                      strokeLinecap="round"
                      transform={`rotate(-90 ${node.x} ${node.y})`}
                      opacity="0.55" />
                  )}

                  {/* Node label */}
                   <text x={node.x} y={node.y + nodeR + 18} textAnchor="middle"
                    fill="#000000" fontSize="14" fontWeight="800" fontFamily="var(--font-mono)">
                    {(node.name || node.domain || 'Unknown').length > 18
                      ? (node.name || node.domain || 'Unknown').slice(0, 16) + '..'
                      : node.name || node.domain || 'Unknown'}
                  </text>

                  {/* QMS badge (scanned vendors) or Confidence badge (inferred vendors) */}
                  {node.qms != null && !isInferred && (
                    <g>
                      <rect x={node.x + nodeR - 4} y={node.y - nodeR - 8}
                        width="30" height="18" rx="4"
                        fill="#ffffff"
                        stroke="#000000" strokeWidth="1" />
                      <text x={node.x + nodeR + 11} y={node.y - nodeR + 6}
                        textAnchor="middle" fill="#000000"
                        fontSize="11" fontWeight="900" fontFamily="var(--font-mono)">
                        {node.qms}
                      </text>
                    </g>
                  )}
                  {isInferred && node.confidence != null && (
                    <g>
                      <rect x={node.x + nodeR - 4} y={node.y - nodeR - 8}
                        width="38" height="18" rx="4"
                        fill="rgba(148,163,184,0.15)"
                        stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 2" />
                      <text x={node.x + nodeR + 15} y={node.y - nodeR + 6}
                        textAnchor="middle" fill="#64748b"
                        fontSize="10" fontWeight="700" fontFamily="var(--font-mono)">
                        ~{node.confidence}%
                      </text>
                    </g>
                  )}

                  {/* Shared bank count badge */}
                  {isSystemic && (
                    <g>
                      <rect x={node.x - nodeR - 18} y={node.y - nodeR - 5}
                        width="20" height="13" rx="3"
                        fill="rgba(249, 115, 22, 0.15)" stroke="#f97316" strokeWidth="0.5" />
                      <text x={node.x - nodeR - 8} y={node.y - nodeR + 5}
                        textAnchor="middle" fill="#f97316"
                        fontSize="7" fontWeight="700" fontFamily="var(--font-mono)">
                        x{shared}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* ── Threat Actor Nodes (Output Layer) ── */}
            {layout.threatNodes.map((threat, i) => (
              <g key={`threat-${i}`}>
                <rect x={threat.x - 14} y={threat.y - 14} width={28} height={28}
                  fill="rgba(239, 68, 68, 0.08)" stroke="#ef4444" strokeWidth="1.5"
                  rx="2"
                  transform={`rotate(45 ${threat.x} ${threat.y})`}
                  filter="url(#glow-threat)"
                  style={{
                    animation: 'pulseCritical 1.5s ease-in-out infinite',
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

          {/* ═══════ COMBINED LEGEND (Role + QMS Tier + Threat Path) ═══════ */}
          <div style={{ borderTop: '2px solid #000000', background: '#ffffff' }}>
            {/* Role Legend Row */}
            <div style={{ padding: '0.6rem 1.5rem', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#111111', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.1em', marginRight: '0.25rem' }}>ROLES</span>
              {Object.entries(ROLE_COLORS).filter(([r]) => vendors.some(v => normalizeRole(v.role) === r)).map(([role, color]) => (
                <span key={role} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#111111', fontFamily: 'var(--font-mono)' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, display: 'inline-block', boxShadow: `0 0 6px ${color}60` }} />
                  {role.charAt(0).toUpperCase() + role.slice(1)}
                </span>
              ))}
              {layout.threatNodes.length > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#ef4444', fontFamily: 'var(--font-mono)' }}>
                  <span style={{ width: '8px', height: '8px', background: '#ef4444', display: 'inline-block', transform: 'rotate(45deg)', boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)' }} />
                  Threat Actor
                </span>
              )}
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#f97316', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', border: '1px dashed #f97316', display: 'inline-block' }} />
                Systemic
              </span>
              {vendors.some(v => v.inferred) && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#94a3b8', fontFamily: 'var(--font-mono)' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', border: '1px dashed #94a3b8', display: 'inline-block' }} />
                  Inferred (~confidence)
                </span>
              )}
            </div>

            {/* QMS Tier Legend Row */}
            <div style={{ padding: '0.5rem 1.5rem', borderTop: '1px solid #00000022', display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#111111', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.1em', marginRight: '0.25rem' }}>QMS TIERS</span>
              {QMS_TIERS.map(tier => (
                <span key={tier.label} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#111111' }}>
                  <span style={{
                    width: '28px', height: '6px', borderRadius: '3px',
                    background: `linear-gradient(90deg, ${tier.color}40, ${tier.color})`,
                    display: 'inline-block',
                  }} />
                  <span style={{ color: tier.color }}>{tier.min}-{tier.max}</span>
                  <span style={{ color: '#111111' }}>{tier.label}</span>
                </span>
              ))}
            </div>

            {/* Connection Type Legend Row */}
            <div style={{ padding: '0.5rem 1.5rem 0.6rem', borderTop: '1px solid rgba(255,255,255,0.04)', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.1em', marginRight: '0.25rem' }}>PATHS</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '14px', borderBottom: '2px solid #00ff94', display: 'inline-block' }} />
                Healthy
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '14px', borderBottom: '2px dashed #f59e0b', display: 'inline-block' }} />
                At-Risk
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                <span style={{ width: '14px', borderBottom: '2px dashed #ef4444', display: 'inline-block' }} />
                Threat Link
              </span>
              {showWeakestPath && weakestPath && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: '#ef4444', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                  <span style={{ width: '14px', borderBottom: '3px dashed #ff0040', display: 'inline-block' }} />
                  Weakest Link Path
                </span>
              )}
            </div>
          </div>
        </div>
      ) : viewMode === 'list' ? (
        /* ═══════ LIST VIEW ═══════ */
        <div style={{ marginBottom: '2rem' }}>
          {/* Role Filter Bar */}
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Filter size={14} color="var(--text-muted)" />
            <button onClick={() => setFilterRole('all')}
              style={{
                padding: '0.35rem 0.75rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem',
                border: filterRole === 'all' ? '1px solid rgba(0, 180, 255, 0.4)' : '1px solid var(--border-color)',
                background: filterRole === 'all' ? 'rgba(0, 180, 255, 0.1)' : 'var(--bg-surface)',
                color: filterRole === 'all' ? '#00b4ff' : 'var(--text-muted)',
              }}>
              All ({vendors.length})
            </button>
            {activeRoles.map(role => {
              const count = vendors.filter(v => normalizeRole(v.role) === role).length;
              return (
                <button key={role} onClick={() => setFilterRole(role)}
                  style={{
                    padding: '0.35rem 0.75rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem',
                    border: filterRole === role ? `1px solid ${ROLE_COLORS[role]}60` : '1px solid var(--border-color)',
                    background: filterRole === role ? `${ROLE_COLORS[role]}15` : 'var(--bg-surface)',
                    color: filterRole === role ? ROLE_COLORS[role] : 'var(--text-muted)',
                    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                  }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: ROLE_COLORS[role], display: 'inline-block' }} />
                  {role.charAt(0).toUpperCase() + role.slice(1)} ({count})
                </button>
              );
            })}
          </div>

          <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)' }}>
                  <th style={thStyle}>Vendor</th>
                  <th style={thStyle}>Role</th>
                  <th style={thStyle}>QMS</th>
                  <th style={thStyle}>TLS</th>
                  <th style={thStyle}>Tier</th>
                  <th style={thStyle}>Shared</th>
                  <th style={thStyle}>Priority</th>
                  <th style={thStyle}>Threats</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.map((v) => {
                  const realIdx = vendors.indexOf(v);
                  const role = v.role || 'unknown';
                  const shared = sharedCounts[realIdx] || 1;
                  const priority = getRemediationPriority(v, shared);
                  return (
                    <tr key={realIdx} style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }}
                      onClick={() => setSelectedNode(selectedNode === realIdx ? null : realIdx)}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.04)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={tdStyle}>
                        {(() => { const RoleIcon = ROLE_ICONS[normalizeRole(role)] || ROLE_ICONS.unknown; return <RoleIcon size={14} color={ROLE_COLORS[normalizeRole(role)]} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />; })()}
                        <span style={{ fontWeight: 500, color: v.inferred ? '#94a3b8' : 'var(--text-primary)' }}>{v.name || 'Unknown'}</span>
                        {v.inferred && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', padding: '1px 5px', borderRadius: '4px', border: '1px dashed #94a3b8', color: '#94a3b8', verticalAlign: 'middle' }}>inferred</span>}
                        {v.domain && <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginLeft: '1.75rem' }}>{v.domain}</div>}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <span style={{ color: v.inferred ? '#94a3b8' : (ROLE_COLORS[normalizeRole(role)] || 'var(--text-muted)'), fontSize: '0.8rem' }}>{role}</span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        {v.inferred
                          ? <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>~{v.confidence}%</span>
                          : <span style={{ fontWeight: 700, color: getTierColor(v.qms) }}>{v.qms ?? '--'}</span>
                        }
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {v.tlsVersion || '--'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        {v.inferred
                          ? <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '10px', color: '#94a3b8', background: 'rgba(148,163,184,0.1)', border: '1px dashed #94a3b8' }}>inferred</span>
                          : <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '10px', color: getTierColor(v.qms), background: `${getTierColor(v.qms)}18` }}>
                              {v.tier || (v.qms != null ? getTierLabel(v.qms) : '--')}
                            </span>
                        }
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        {shared > 1 ? (
                          <span style={{ color: '#f97316', fontWeight: 600, fontSize: '0.85rem' }}>
                            {shared} banks
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>1</span>
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.7rem', padding: '2px 8px', borderRadius: '10px',
                          color: priority.color, background: `${priority.color}15`, fontWeight: 600,
                        }}>
                          {priority.label}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {v.threatActors?.length > 0 ? v.threatActors.join(', ') : '--'}
                      </td>
                    </tr>
                  );
                })}
                {filteredVendors.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No vendors discovered — try running a full scan
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* ═══════ Enhanced Vendor Detail Panel ═══════ */}
      {selectedVendor && (() => {
        const vendorIdx = selectedNode;
        const shared = sharedCounts[vendorIdx] || 1;
        const priority = getRemediationPriority(selectedVendor, shared);
        const role = normalizeRole(selectedVendor.role);

        return (
          <div style={{
            background: 'var(--bg-surface)', border: `1px solid ${ROLE_COLORS[role]}40`,
            borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem',
            boxShadow: `0 0 20px ${ROLE_COLORS[role]}08`,
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ color: 'var(--text-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                {(() => { const RoleIcon = ROLE_ICONS[role] || ROLE_ICONS.unknown; return <RoleIcon size={18} color={ROLE_COLORS[role]} />; })()}
                {selectedVendor.name || 'Unknown Vendor'}
                <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '10px', color: ROLE_COLORS[role], background: `${ROLE_COLORS[role]}15`, fontWeight: 500 }}>
                  {selectedVendor.role || 'unknown'}
                </span>
              </h3>
              <button onClick={() => setSelectedNode(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.25rem 0.5rem' }}>X</button>
            </div>

            {/* Key Metrics Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ padding: '0.75rem', background: selectedVendor.inferred ? 'rgba(148,163,184,0.06)' : 'var(--bg-main)', borderRadius: '8px', textAlign: 'center', border: selectedVendor.inferred ? '1px dashed #94a3b8' : 'none' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {selectedVendor.inferred ? 'Confidence' : 'QMS Score'}
                </div>
                {selectedVendor.inferred
                  ? <><div style={{ color: '#94a3b8', fontWeight: 700, fontSize: '1.5rem' }}>~{selectedVendor.confidence}%</div>
                      <div style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: '0.15rem' }}>INFERRED</div></>
                  : <><div style={{ color: getTierColor(selectedVendor.qms), fontWeight: 700, fontSize: '1.5rem' }}>{selectedVendor.qms ?? '--'}</div>
                      <div style={{ fontSize: '0.65rem', color: getTierColor(selectedVendor.qms), marginTop: '0.15rem' }}>
                        {selectedVendor.qms != null ? getTierLabel(selectedVendor.qms) : ''}
                      </div></>
                }
              </div>
              <div style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>TLS Version</div>
                <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '1.1rem', fontWeight: 600 }}>
                  {selectedVendor.tlsVersion || '--'}
                </div>
              </div>
              <div style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Key Algorithm</div>
                <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 600 }}>
                  {selectedVendor.keyAlgorithm || '--'}
                </div>
              </div>
              <div style={{ padding: '0.75rem', background: shared > 1 ? 'rgba(249, 115, 22, 0.08)' : 'var(--bg-main)', borderRadius: '8px', textAlign: 'center', border: shared > 1 ? '1px solid rgba(249, 115, 22, 0.2)' : 'none' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Shared Banks</div>
                <div style={{ color: shared > 1 ? '#f97316' : 'var(--text-primary)', fontWeight: 700, fontSize: '1.5rem' }}>{shared}</div>
                {shared > 1 && <div style={{ fontSize: '0.6rem', color: '#f97316', marginTop: '0.15rem' }}>SYSTEMIC</div>}
              </div>
              <div style={{
                padding: '0.75rem', borderRadius: '8px', textAlign: 'center',
                background: `${priority.color}08`, border: `1px solid ${priority.color}25`,
              }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Remediation</div>
                <div style={{ color: priority.color, fontWeight: 700, fontSize: '0.95rem' }}>{priority.level}</div>
                <div style={{ fontSize: '0.6rem', color: priority.color, marginTop: '0.15rem' }}>{priority.label}</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Domain</div>
                <div style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', wordBreak: 'break-all' }}>
                  {selectedVendor.domain || '--'}
                </div>
              </div>
            </div>

            {/* Cipher / Cert Details */}
            {(selectedVendor.cipherSuite || selectedVendor.keyAlgorithm || selectedVendor.certIssuer) && (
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

            {/* Threat Actors */}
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
                  {selectedVendor.cnameChain.join(' \u2192 ')}
                </div>
              </div>
            )}

            {/* Inferred Basis (for subdomain/VPN inferred vendors) */}
            {selectedVendor.inferred && selectedVendor.discovered_via && (
              <div style={{ marginBottom: '0.75rem', padding: '0.75rem', background: 'rgba(148,163,184,0.06)', borderRadius: '8px', border: '1px dashed #94a3b8' }}>
                <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Info size={13} /> Inferred Basis
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>{selectedVendor.discovered_via}</div>
                <div style={{ color: '#94a3b8', fontSize: '0.7rem', marginTop: '0.35rem' }}>
                  Not directly scanned — vendor identity inferred from subdomain semantics or VPN endpoint classification. Confidence: ~{selectedVendor.confidence}%
                </div>
              </div>
            )}

            {/* Quantum Readiness Assessment */}
            <div style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: '8px', marginTop: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <Info size={13} color="var(--text-muted)" />
                <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quantum Readiness Assessment</span>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {selectedVendor.qms != null && selectedVendor.qms >= 80 && 'This vendor demonstrates strong quantum migration readiness. Continue monitoring for algorithm updates.'}
                {selectedVendor.qms != null && selectedVendor.qms >= 60 && selectedVendor.qms < 80 && 'This vendor has moderate quantum readiness. Review key exchange mechanisms and plan TLS upgrade path.'}
                {selectedVendor.qms != null && selectedVendor.qms >= 40 && selectedVendor.qms < 60 && 'Vendor requires attention. Weak cryptographic primitives detected. Initiate vendor engagement for migration timeline.'}
                {selectedVendor.qms != null && selectedVendor.qms >= 20 && selectedVendor.qms < 40 && 'HIGH RISK: Vendor uses vulnerable cryptographic methods. Escalate to vendor management for immediate remediation plan.'}
                {selectedVendor.qms != null && selectedVendor.qms < 20 && 'CRITICAL: Vendor is highly exposed to quantum threats. Recommend immediate vendor replacement or enforce cryptographic policy compliance.'}
                {selectedVendor.qms == null && 'Unable to assess quantum readiness. Insufficient cryptographic data from this vendor.'}
              </div>
            </div>
          </div>
        );
      })()}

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
