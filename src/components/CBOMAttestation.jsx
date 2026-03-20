import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Shield, ShieldCheck, Copy, Check, Download, RefreshCw,
  AlertTriangle, Hash, GitBranch, Clock,
} from 'lucide-react';
import { API_BASE } from '../config';

/* ── constants ────────────────────────────────────────────── */
const CYAN = '#0891b2';
const GREEN = '#22c55e';
const RED = '#ef4444';
const AMBER = '#f59e0b';
const MONO = "'JetBrains Mono', 'Fira Code', monospace";
const BG_MAIN = '#ffffff';
const CARD_BG = '#fceecc';
const BORDER = '#000000';
const TEXT = '#111111';
const TEXT_MUTED = '#374151';
const TEXT_DIM = '#4b5563';
const DASH_YELLOW = '#FFD400';

const VERIFY_STATUS = { VALID: 'VALID', TAMPERED: 'TAMPERED', UNVERIFIED: 'UNVERIFIED' };

/* ── shared inline styles ─────────────────────────────────── */

const S = {
  container: {
    background: BG_MAIN,
    border: `3px solid ${BORDER}`,
    borderRadius: 12,
    padding: 28,
    fontFamily: MONO,
    color: TEXT,
    position: 'relative',
    overflow: 'hidden',
    boxShadow: '6px 6px 0px #000000'
  },
  glowBar: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 2,
    background: `linear-gradient(90deg, transparent, ${DASH_YELLOW}, transparent)`,
  },
  heading: {
    fontSize: 18, fontWeight: 700, color: TEXT,
    display: 'flex', alignItems: 'center', gap: 10, margin: 0,
  },
  subHeading: {
    fontSize: 14, fontWeight: 700, color: TEXT,
    textTransform: 'uppercase', letterSpacing: 1.5,
    marginBottom: 12, marginTop: 0,
  },
  card: {
    background: CARD_BG,
    border: `3px solid ${BORDER}`,
    borderRadius: 10, padding: 20, marginTop: 16,
    color: TEXT,
    boxShadow: '4px 4px 0px #000000'
  },
  badge: (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6,
    padding: '4px 12px', borderRadius: 999,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
    fontFamily: MONO,
    color,
    background: '#fff8d2',
    border: `2px solid ${BORDER}`,
  }),
  mono: {
    fontFamily: MONO, fontSize: 12, color: TEXT_MUTED,
    background: '#fff8d2', padding: '3px 8px',
    borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 6,
    maxWidth: '100%', overflow: 'hidden',
    border: `1px solid ${BORDER}`,
  },
  btn: (accent = CYAN) => ({
    display: 'inline-flex', alignItems: 'center', gap: 8,
    padding: '10px 20px', borderRadius: 8,
    border: `1px solid ${accent}`,
    background: `${accent}18`,
    color: accent, fontFamily: MONO,
    fontSize: 13, fontWeight: 600,
    cursor: 'pointer', transition: 'all 0.2s',
  }),
  btnSm: (accent = CYAN) => ({
    display: 'inline-flex', alignItems: 'center', gap: 4,
    padding: '4px 10px', borderRadius: 6,
    border: `1px solid ${accent}50`,
    background: 'transparent',
    color: accent, fontFamily: MONO,
    fontSize: 11, cursor: 'pointer',
  }),
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
    gap: 14, marginTop: 14,
  },
  fieldLabel: {
    fontSize: 10, fontWeight: 600, color: TEXT_DIM,
    textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 4,
  },
  fieldValue: {
    fontSize: 13, color: TEXT, fontFamily: MONO, wordBreak: 'break-all',
  },
  divider: {
    border: 'none', borderTop: '1px solid rgba(8,145,178,0.12)', margin: '20px 0',
  },
};

/* ── helpers ───────────────────────────────────────────────── */

function truncHex(hex, len = 10) {
  if (!hex || hex.length <= len * 2 + 3) return hex || '—';
  return `${hex.slice(0, len)}...${hex.slice(-len)}`;
}

function formatTs(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      dateStyle: 'medium', timeStyle: 'short',
    });
  } catch { return ts; }
}

function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [text]);
  return (
    <button onClick={handleCopy} style={{ ...S.btnSm(), padding: '2px 6px' }} title="Copy">
      {copied ? <Check size={12} color={GREEN} /> : <Copy size={12} />}
    </button>
  );
}

/* ── verification animation steps ─────────────────────────── */

const VERIFY_STEPS = [
  { label: 'Hashing CBOM components', icon: Hash },
  { label: 'Rebuilding Merkle tree', icon: GitBranch },
  { label: 'Comparing root hashes', icon: ShieldCheck },
];

/* ── Merkle Tree SVG ──────────────────────────────────────── */

function MerkleTreeViz({ merkleTree }) {
  if (!merkleTree) return null;

  const root = merkleTree.root || merkleTree.merkle_root || '';
  const branches = merkleTree.branches || merkleTree.branch_hashes || [];
  const leaves = merkleTree.leaves || merkleTree.leaf_hashes || [];

  const svgW = 700;
  const svgH = Math.max(260, 100 + (leaves.length > 4 ? 40 : 0));
  const midX = svgW / 2;

  // Positions
  const rootY = 40;
  const branchY = 120;
  const leafY = 200;

  const branchCount = branches.length || Math.ceil(leaves.length / 2) || 2;
  const branchSpacing = Math.min(180, (svgW - 100) / Math.max(branchCount, 1));
  const branchStartX = midX - ((branchCount - 1) * branchSpacing) / 2;

  const leafCount = leaves.length || 4;
  const leafSpacing = Math.min(120, (svgW - 80) / Math.max(leafCount, 1));
  const leafStartX = midX - ((leafCount - 1) * leafSpacing) / 2;

  const nodeR = 28;

  function hashLabel(h) {
    if (!h) return '??';
    return h.slice(0, 6);
  }

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${svgW} ${svgH}`}
      style={{ maxWidth: svgW, display: 'block', margin: '12px auto 0' }}
    >
      <defs>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CYAN} stopOpacity="0.7" />
          <stop offset="100%" stopColor={CYAN} stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Lines: root → branches */}
      {Array.from({ length: branchCount }).map((_, i) => {
        const bx = branchStartX + i * branchSpacing;
        return (
          <line key={`rb-${i}`}
            x1={midX} y1={rootY + nodeR}
            x2={bx} y2={branchY - nodeR}
            stroke="url(#lineGrad)" strokeWidth={1.5}
          />
        );
      })}

      {/* Lines: branches → leaves */}
      {Array.from({ length: leafCount }).map((_, i) => {
        const lx = leafStartX + i * leafSpacing;
        const bIdx = Math.min(Math.floor(i / Math.max(1, Math.ceil(leafCount / branchCount))), branchCount - 1);
        const bx = branchStartX + bIdx * branchSpacing;
        return (
          <line key={`bl-${i}`}
            x1={bx} y1={branchY + nodeR}
            x2={lx} y2={leafY - nodeR}
            stroke="url(#lineGrad)" strokeWidth={1}
          />
        );
      })}

      {/* Root node */}
      <circle cx={midX} cy={rootY} r={nodeR}
        fill="rgba(8,145,178,0.15)" stroke={CYAN} strokeWidth={2} filter="url(#glow)" />
      <text x={midX} y={rootY + 1} textAnchor="middle" dominantBaseline="middle"
        fill={CYAN} fontSize={9} fontFamily={MONO} fontWeight={700}>
        {hashLabel(root)}
      </text>
      <text x={midX} y={rootY - nodeR - 8} textAnchor="middle"
        fill={TEXT_DIM} fontSize={9} fontFamily={MONO}>ROOT</text>

      {/* Branch nodes */}
      {Array.from({ length: branchCount }).map((_, i) => {
        const bx = branchStartX + i * branchSpacing;
        const h = branches[i] || '';
        return (
          <g key={`branch-${i}`}>
            <circle cx={bx} cy={branchY} r={nodeR}
              fill="rgba(8,145,178,0.08)" stroke={`${CYAN}80`} strokeWidth={1.5} />
            <text x={bx} y={branchY + 1} textAnchor="middle" dominantBaseline="middle"
              fill={TEXT_MUTED} fontSize={8} fontFamily={MONO}>
              {hashLabel(h)}
            </text>
          </g>
        );
      })}

      {/* Leaf nodes */}
      {Array.from({ length: leafCount }).map((_, i) => {
        const lx = leafStartX + i * leafSpacing;
        const h = leaves[i] || '';
        return (
          <g key={`leaf-${i}`}>
            <circle cx={lx} cy={leafY} r={nodeR - 4}
              fill="rgba(34,197,94,0.08)" stroke={`${GREEN}60`} strokeWidth={1} />
            <text x={lx} y={leafY + 1} textAnchor="middle" dominantBaseline="middle"
              fill={TEXT_DIM} fontSize={7} fontFamily={MONO}>
              {hashLabel(h)}
            </text>
            <text x={lx} y={leafY + nodeR + 6} textAnchor="middle"
              fill={TEXT_MUTED} fontSize={7} fontFamily={MONO}>C{i}</text>
          </g>
        );
      })}

      {/* Labels */}
  <text x={16} y={branchY + 4} fill={TEXT_MUTED} fontSize={8} fontFamily={MONO}>BRANCHES</text>
  <text x={16} y={leafY + 4} fill={TEXT_MUTED} fontSize={8} fontFamily={MONO}>LEAVES</text>
    </svg>
  );
}

/* ── Verification Panel ───────────────────────────────────── */

function VerificationPanel({ scanId, attestation, onRefresh }) {
  const [verifying, setVerifying] = useState(false);
  const [step, setStep] = useState(-1);
  const [result, setResult] = useState(null); // { status, message }
  const timer = useRef(null);

  const runVerification = useCallback(async () => {
    setVerifying(true);
    setResult(null);
    setStep(0);

    // Animate through steps
    for (let i = 0; i < VERIFY_STEPS.length; i++) {
      await new Promise((r) => { timer.current = setTimeout(r, 800); });
      setStep(i + 1);
    }

    try {
      const res = await fetch(`${API_BASE}/api/cbom/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scan_id: scanId,
          attestation_id: attestation?.attestation_id,
        }),
      });
      const data = await res.json();
      setResult({
        status: data.verification_status || data.status || 'UNVERIFIED',
        message: data.message || (data.verified ? 'Integrity verified' : 'Verification complete'),
      });
      if (onRefresh) onRefresh();
    } catch (err) {
      setResult({ status: 'UNVERIFIED', message: `Error: ${err.message}` });
    } finally {
      setVerifying(false);
      setStep(-1);
    }
  }, [scanId, attestation, onRefresh]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const statusColor = (s) =>
    s === VERIFY_STATUS.VALID ? GREEN : s === VERIFY_STATUS.TAMPERED ? RED : AMBER;

  const currentStatus = result?.status || attestation?.verification_status || 'UNVERIFIED';

  return (
    <div style={S.card}>
      <h4 style={S.subHeading}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <RefreshCw size={14} color={CYAN} /> Integrity Verification
        </span>
      </h4>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={S.fieldLabel}>Current Status</div>
          <span style={S.badge(statusColor(currentStatus))}>
            {currentStatus === VERIFY_STATUS.VALID && <ShieldCheck size={13} />}
            {currentStatus === VERIFY_STATUS.TAMPERED && <AlertTriangle size={13} />}
            {currentStatus === VERIFY_STATUS.UNVERIFIED && <Shield size={13} />}
            {currentStatus}
          </span>
        </div>

        {result?.message && (
          <div style={{ fontSize: 12, color: TEXT_MUTED, flex: 1 }}>
            {result.message}
          </div>
        )}

        <button
          onClick={runVerification}
          disabled={verifying}
          style={{
            ...S.btn(CYAN),
            opacity: verifying ? 0.6 : 1,
            cursor: verifying ? 'not-allowed' : 'pointer',
            marginLeft: 'auto',
          }}
        >
          <RefreshCw size={14} style={verifying ? { animation: 'cbom-spin 1s linear infinite' } : {}} />
          {verifying ? 'Verifying...' : 'Re-verify'}
        </button>
      </div>

      {/* Animated steps */}
      {verifying && (
        <div style={{ marginTop: 18, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {VERIFY_STEPS.map((s, i) => {
            const done = step > i;
            const active = step === i;
            const Icon = s.icon;
            return (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 14px', borderRadius: 8,
                background: done ? `${GREEN}15` : active ? `${CYAN}15` : 'rgba(100,116,139,0.08)',
                border: `1px solid ${done ? `${GREEN}40` : active ? `${CYAN}40` : 'rgba(100,116,139,0.15)'}`,
                transition: 'all 0.3s',
              }}>
                <Icon size={13} color={done ? GREEN : active ? CYAN : TEXT_MUTED} />
                <span style={{
                  fontSize: 11, fontFamily: MONO,
                  color: done ? GREEN : active ? CYAN : TEXT_DIM,
                }}>
                  {s.label}
                </span>
                {done && <Check size={12} color={GREEN} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Main Component ───────────────────────────────────────── */

export default function CBOMAttestation({ scanId, scanData }) {
  const [attestation, setAttestation] = useState(null);
  const [merkleTree, setMerkleTree] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attesting, setAttesting] = useState(false);
  const [error, setError] = useState(null);

  const fetchAttestation = useCallback(async () => {
    if (!scanId) { setLoading(false); return; }
    try {
      const res = await fetch(`${API_BASE}/api/cbom/${scanId}/attestation`);
      if (res.ok) {
        const data = await res.json();
        // Backend returns { attestation: {...}, merkle_tree: {...}, verification: {...} }
        // Extract the attestation object and merge verification status
        const att = data.attestation || data;
        const verification = data.verification || {};

        // Map backend field names to frontend expected names
        const normalizedAttestation = {
          ...att,
          attestation_id: att.attestation_id,
          cbom_hash: att.cbom_hash_sha256 || att.cbom_hash,
          merkle_root: att.merkle_root,
          timestamp: att.timestamp,
          domain: att.domain,
          qms_score: att.qms_score_at_attestation ?? att.qms_score,
          signer: att.signer || att.signed_by,
          verification_status: verification.status?.toUpperCase() || att.verification_status,
        };

        setAttestation(normalizedAttestation);

        // Get merkle tree from stored data
        const merkle = data.merkle_tree || att.merkle_tree || att.merkleTree || data.merkle_tree_summary;
        if (merkle) {
          setMerkleTree(merkle);
        }
      } else if (res.status === 404) {
        setAttestation(null);
      } else {
        throw new Error(`Status ${res.status}`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [scanId]);

  useEffect(() => { fetchAttestation(); }, [fetchAttestation]);

  const handleAttest = useCallback(async () => {
    setAttesting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/cbom/${scanId}/attest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scan_data: scanData }),
      });
      if (!res.ok) throw new Error(`Attestation failed (${res.status})`);
      const data = await res.json();

      // Backend returns { success, attestation, merkle_tree_summary }
      const att = data.attestation || data;
      const normalizedAttestation = {
        ...att,
        attestation_id: att.attestation_id,
        cbom_hash: att.cbom_hash_sha256 || att.cbom_hash,
        merkle_root: att.merkle_root,
        timestamp: att.timestamp,
        domain: att.domain,
        qms_score: att.qms_score_at_attestation ?? att.qms_score,
        signer: att.signer || att.signed_by,
        verification_status: 'VALID',
      };

      setAttestation(normalizedAttestation);

      // Get merkle tree from response
      const merkle = data.merkle_tree_summary || att.merkle_tree || att.merkleTree;
      if (merkle) {
        setMerkleTree(merkle);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setAttesting(false);
    }
  }, [scanId, scanData]);

  const handleExport = useCallback(() => {
    if (!attestation) return;
    const blob = new Blob(
      [JSON.stringify(attestation, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cbom-attestation-${scanId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [attestation, scanId]);

  /* ── render ── */

  if (loading) {
    return (
      <div style={S.container}>
        <div style={S.glowBar} />
        <div style={{ textAlign: 'center', padding: 40, color: TEXT_DIM, fontSize: 13 }}>
          <RefreshCw size={20} color={CYAN} style={{ animation: 'cbom-spin 1s linear infinite' }} />
          <div style={{ marginTop: 10 }}>Loading attestation data...</div>
        </div>
        <style>{`@keyframes cbom-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  return (
    <div style={S.container}>
      <div style={S.glowBar} />
      <style>{`@keyframes cbom-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <h3 style={S.heading}>
          <Shield size={20} color={CYAN} />
          CBOM Blockchain Attestation
        </h3>

        {attestation && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleExport} style={S.btn(CYAN)}>
              <Download size={14} /> Export JSON
            </button>
          </div>
        )}
      </div>

      {error && (
        <div style={{
          marginTop: 12, padding: '10px 16px', borderRadius: 8,
          background: `${RED}12`, border: `1px solid ${RED}30`,
          fontSize: 12, color: RED, display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {/* ── Not Attested State ── */}
      {!attestation && (
        <div style={{ ...S.card, textAlign: 'center', padding: 36 }}>
          <Shield size={40} color={TEXT_MUTED} style={{ marginBottom: 16 }} />
          <div style={{ fontSize: 15, color: TEXT_MUTED, marginBottom: 8 }}>
            This CBOM has not been attested yet
          </div>
          <div style={{ fontSize: 12, color: TEXT_DIM, marginBottom: 20, maxWidth: 480, margin: '0 auto 20px' }}>
            Attestation creates a cryptographic proof of your CBOM by hashing all components
            into a Merkle tree and recording the root hash on a blockchain-anchored ledger.
            This enables tamper-evident verification of your cryptographic inventory.
          </div>
          <button
            onClick={handleAttest}
            disabled={attesting}
            style={{
              ...S.btn(CYAN),
              padding: '12px 28px', fontSize: 14,
              opacity: attesting ? 0.6 : 1,
              cursor: attesting ? 'not-allowed' : 'pointer',
            }}
          >
            {attesting ? (
              <>
                <RefreshCw size={16} style={{ animation: 'cbom-spin 1s linear infinite' }} />
                Attesting...
              </>
            ) : (
              <>
                <ShieldCheck size={16} /> Attest CBOM
              </>
            )}
          </button>
        </div>
      )}

      {/* ── Attested: Details ── */}
      {attestation && (
        <>
          {/* Status badge */}
          <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={S.badge(GREEN)}>
              <ShieldCheck size={14} /> ATTESTED
            </span>
            {attestation.verification_status && (
              <span style={S.badge(
                attestation.verification_status === VERIFY_STATUS.VALID ? GREEN
                  : attestation.verification_status === VERIFY_STATUS.TAMPERED ? RED : AMBER
              )}>
                {attestation.verification_status === VERIFY_STATUS.VALID && <ShieldCheck size={13} />}
                {attestation.verification_status === VERIFY_STATUS.TAMPERED && <AlertTriangle size={13} />}
                {attestation.verification_status === VERIFY_STATUS.UNVERIFIED && <Shield size={13} />}
                {attestation.verification_status}
              </span>
            )}
          </div>

          {/* Details card */}
          <div style={S.card}>
            <h4 style={S.subHeading}>Attestation Record</h4>
            <div style={S.grid}>
              {/* CBOM Hash */}
              <div>
                <div style={S.fieldLabel}>CBOM Hash (SHA-256)</div>
                <div style={S.mono}>
                  <Hash size={12} color={CYAN} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {truncHex(attestation.cbom_hash)}
                  </span>
                  <CopyBtn text={attestation.cbom_hash || ''} />
                </div>
              </div>

              {/* Merkle Root */}
              <div>
                <div style={S.fieldLabel}>Merkle Root</div>
                <div style={S.mono}>
                  <GitBranch size={12} color={CYAN} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {truncHex(attestation.merkle_root)}
                  </span>
                  <CopyBtn text={attestation.merkle_root || ''} />
                </div>
              </div>

              {/* Attestation ID */}
              <div>
                <div style={S.fieldLabel}>Attestation ID</div>
                <div style={S.fieldValue}>
                  {attestation.attestation_id || '—'}
                </div>
              </div>

              {/* Timestamp */}
              <div>
                <div style={S.fieldLabel}>Timestamp</div>
                <div style={{ ...S.fieldValue, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={12} color={TEXT_DIM} />
                  {formatTs(attestation.timestamp || attestation.created_at)}
                </div>
              </div>

              {/* Domain */}
              <div>
                <div style={S.fieldLabel}>Domain</div>
                <div style={S.fieldValue}>
                  {attestation.domain || scanData?.domain || '—'}
                </div>
              </div>

              {/* QMS Score */}
              <div>
                <div style={S.fieldLabel}>QMS Score at Attestation</div>
                <div style={{ ...S.fieldValue, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{
                    color: (attestation.qms_score ?? 0) >= 70 ? GREEN
                      : (attestation.qms_score ?? 0) >= 40 ? AMBER : RED,
                    fontWeight: 700,
                  }}>
                    {attestation.qms_score ?? '—'}
                  </span>
                  {attestation.qms_score != null && (
                    <span style={{ fontSize: 11, color: TEXT_DIM }}>/ 100</span>
                  )}
                </div>
              </div>

              {/* Signer */}
              <div>
                <div style={S.fieldLabel}>Signer</div>
                <div style={S.fieldValue}>
                  {attestation.signer || attestation.signed_by || '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Merkle Tree Visualization */}
          <div style={S.card}>
            <h4 style={S.subHeading}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <GitBranch size={14} color={CYAN} /> Merkle Tree
              </span>
            </h4>
            <div style={{ fontSize: 11, color: TEXT_DIM, marginBottom: 8 }}>
              Each leaf represents a hashed CBOM component. Branch nodes combine child hashes.
              The root hash is the attestation anchor.
            </div>
            {merkleTree ? (
              <MerkleTreeViz merkleTree={merkleTree} />
            ) : (
              <div style={{
                textAlign: 'center', padding: 28, color: TEXT_MUTED, fontSize: 12,
              }}>
                Merkle tree structure not available in attestation response.
              </div>
            )}
          </div>

          {/* Verification Panel */}
          <VerificationPanel
            scanId={scanId}
            attestation={attestation}
            onRefresh={fetchAttestation}
          />

          <hr style={S.divider} />
        </>
      )}
    </div>
  );
}
