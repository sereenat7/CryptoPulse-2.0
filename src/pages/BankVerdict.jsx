import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { fetchTierConfig, getTierFromQms, getTierDisplay } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  HelpCircle,
  Search,
  ArrowLeft,
  Mail,
  Share2,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Info,
  BarChart3,
  Clock,
  FileText,
  Copy,
  ExternalLink,
  Trophy,
  XCircle
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

/**
 * Risk timelines are now derived from the bank's real confidentialityHorizon
 * data returned by the backend. This mapper converts backend horizon format
 * to the display format used in the verdict page.
 */
function mapHorizonToRiskTimelines(horizon) {
  const unknown = { status: 'unknown', year: null };
  if (!horizon || typeof horizon !== 'object' || Object.keys(horizon).length === 0) {
    return {
      moneyToday: unknown,
      upi: unknown,
      loanDocs: unknown,
      kyc: unknown,
      fd: unknown,
    };
  }
  const map = (key) => {
    const h = horizon[key];
    if (!h || typeof h !== 'object') return unknown;
    const s = (typeof h.status === 'string' ? h.status : 'UNKNOWN').toUpperCase();
    // Backend uses "action_deadline" not "year"
    const year = h.action_deadline ?? h.year ?? null;
    return {
      status: s === 'SAFE' ? 'safe' : s === 'WARNING' ? 'warning' : s === 'CRITICAL' ? 'danger' : 'unknown',
      year: typeof year === 'number' ? year : null,
    };
  };
  return {
    moneyToday: { status: 'safe', year: null }, // Session keys — always safe
    upi: map('upiTransactions'),
    loanDocs: map('loanSignatures'),
    kyc: map('kycDocuments'),
    fd: map('transactionRecords'),
  };
}

export default function BankVerdict() {
  const { bankId } = useParams();
  const [email, setEmail] = useState('');
  const [alertSet, setAlertSet] = useState(false);
  const [bank, setBank] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [allBanks, setAllBanks] = useState([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const fetchBank = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/banks/${bankId}`);
        if (response.ok) {
          const data = await response.json();
          setBank(data);
        } else {
          setError('Bank not found');
        }
      } catch {
        setError('Could not connect to backend server. Make sure it is running on port 8000.');
      } finally {
        setLoading(false);
      }
    };
    const fetchAllBanks = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/banks`);
        if (response.ok) {
          const data = await response.json();
          setAllBanks(data.banks || data || []);
        }
      } catch { /* non-critical */ }
    };
    fetchBank();
    fetchAllBanks();
    fetchTierConfig();
  }, [bankId]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '6rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Search size={48} style={{ marginBottom: '1.5rem', color: 'var(--accent-cyan)', opacity: 0.8 }} className="animate-pulse" />
          <h2 style={{ fontSize: '1.5rem', fontWeight: 500, color: 'var(--text-primary)' }}>Scanning {bankId}'s Configuration</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.75rem' }}>
            Performing live real-time analysis
          </div>
        </div>
      </div>
    );
  }

  if (error || !bank) {
    return (
      <div className="container" style={{ padding: '6rem 24px', textAlign: 'center' }}>
        <AlertTriangle size={48} style={{ marginBottom: '1.5rem', color: 'var(--text-muted)', margin: '0 auto' }} />
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem', fontSize: '1.5rem' }}>Bank Not Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2.5rem' }}>{error || 'We do not have verifiable security data for this institution yet.'}</p>
        <Link to="/" style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none', fontWeight: 500 }}>
          <ArrowLeft size={16} /> Check another bank
        </Link>
      </div>
    );
  }

  const qms = bank.bankQms;
  const tier = bank.tier && bank.tier !== 'pending' && bank.tier !== 'unknown' ? bank.tier : getTierFromQms(qms);
  const tierConfig = getTierDisplay(tier);
  // confidentialityHorizon may be { horizon: { ... } } or flat { kycDocuments: ... }
  const rawHorizon = bank.confidentialityHorizon || {};
  const horizonData = (rawHorizon.horizon && typeof rawHorizon.horizon === 'object')
    ? rawHorizon.horizon
    : rawHorizon;
  const risks = mapHorizonToRiskTimelines(horizonData);
  // Safety: ensure hndlStatus is a string, not an object
  const hndlStatus = typeof bank.hndlStatus === 'string' ? bank.hndlStatus : null;
  const isScanned = qms !== null && qms !== undefined;

  // Determine quantum-safe verdict
  const isQuantumSafe = isScanned && qms >= 80 && (tier === 'migration-ready');
  const verdictColor = isQuantumSafe ? '#00ff94' : '#ef4444';
  const verdictBg = isQuantumSafe ? 'rgba(0, 255, 148, 0.06)' : 'rgba(239, 68, 68, 0.06)';
  const verdictBorder = isQuantumSafe ? 'rgba(0, 255, 148, 0.3)' : 'rgba(239, 68, 68, 0.3)';

  // Leaderboard position
  const scannedBanks = allBanks.filter(b => b.bankQms !== null && b.bankQms !== undefined);
  const sortedByQms = [...scannedBanks].sort((a, b) => (b.bankQms ?? 0) - (a.bankQms ?? 0));
  const leaderboardPosition = sortedByQms.findIndex(b => b.id === bank.id) + 1;
  const totalBanks = scannedBanks.length;
  const industryAvgQms = totalBanks > 0 ? Math.round(scannedBanks.reduce((s, b) => s + (b.bankQms ?? 0), 0) / totalBanks) : 0;

  // Data-at-risk items with shelf life
  const dataAtRisk = [
    { label: 'KYC Documents', sublabel: 'Aadhaar, PAN, photographs', icon: FileText, shelfLife: 'Lifetime', ...risks.kyc },
    { label: 'Loan Agreements', sublabel: 'Home loan, personal loan contracts', icon: FileText, shelfLife: '20 years', ...risks.loanDocs },
    { label: 'Transaction Records', sublabel: 'NEFT, RTGS, account history', icon: BarChart3, shelfLife: '10 years', ...risks.fd },
    { label: 'UPI Transactions', sublabel: 'Real-time payment metadata', icon: ExternalLink, shelfLife: '8 years', ...risks.upi },
    { label: 'Account Statements', sublabel: 'Balance, interest, deposits', icon: Building2, shelfLife: '10 years', ...risks.fd },
  ];

  const handleSetAlert = async (e) => {
    e.preventDefault();
    if (email) {
      try {
        await fetch(`${API_BASE}/api/alerts/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, bankId: bank.id, domain: bank.domain })
        });
      } catch { /* continue anyway */ }
      setAlertSet(true);
    }
  };

  const shareUrl = `https://cryptopulse.in/check/${bank.id}`;
  const shareText = `${bank.name} scored ${isScanned ? `${qms}/100` : 'N/A'} on quantum readiness. ${isQuantumSafe ? 'They are quantum-safe!' : 'They are NOT yet quantum-safe.'} Check your bank's score:`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(`${shareText} ${shareUrl}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <motion.div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '720px' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
      <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
        <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '2rem' }}>
          <ArrowLeft size={16} /> Back to all banks
        </Link>
      </motion.div>

      {/* Source Badge */}
      {bank.source && (
        <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', padding: '4px 12px', borderRadius: '12px', background: 'rgba(0, 255, 148, 0.1)', color: '#00ff94', border: '1px solid rgba(0, 255, 148, 0.25)' }}>
            <ShieldCheck size={14} />
            Source: {bank.source === 'quick_scan' ? 'Live TLS Handshake' : bank.source === 'real_scan' ? 'Full Scan' : String(bank.source || 'Unknown')}
          </span>
        </div>
      )}

      {/* ============ QUANTUM-SAFE VERDICT BANNER ============ */}
      {isScanned && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          style={{
            background: verdictBg,
            border: `2px solid ${verdictBorder}`,
            borderRadius: '20px',
            padding: '2rem 1.75rem',
            marginBottom: '2.5rem',
            textAlign: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Subtle gradient overlay */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: isQuantumSafe
              ? 'radial-gradient(ellipse at center top, rgba(0, 255, 148, 0.08) 0%, transparent 70%)'
              : 'radial-gradient(ellipse at center top, rgba(239, 68, 68, 0.08) 0%, transparent 70%)',
            pointerEvents: 'none',
          }} />

          <div style={{ position: 'relative', zIndex: 1 }}>
            {/* Shield Icon */}
            <div style={{
              width: '80px', height: '80px', borderRadius: '50%',
              background: isQuantumSafe ? 'rgba(0, 255, 148, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              border: `2px solid ${isQuantumSafe ? 'rgba(0, 255, 148, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.25rem',
            }}>
              {isQuantumSafe
                ? <ShieldCheck size={40} color="#00ff94" />
                : <ShieldOff size={40} color="#ef4444" />
              }
            </div>

            {/* Verdict Text */}
            <h2 style={{
              fontSize: '1.6rem', fontWeight: 700, color: verdictColor,
              margin: '0 0 0.75rem', lineHeight: 1.3,
            }}>
              {bank.name} is {isQuantumSafe ? '' : 'NOT '}Quantum-Safe
            </h2>

            <p style={{
              color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.6,
              maxWidth: '520px', margin: '0 auto',
            }}>
              {isQuantumSafe
                ? `This institution has achieved a quantum readiness score of ${qms}/100, placing it among the banks prepared for the post-quantum cryptography transition.`
                : `With a quantum readiness score of ${qms}/100, this institution's current encryption could be broken by quantum computers expected within the next decade. Customer data encrypted today may not remain confidential.`
              }
            </p>
          </div>
        </motion.div>
      )}

      {/* Bank Header */}
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {getBankLogoPath(bank.name) ? (
            <img
              src={getBankLogoPath(bank.name)}
              alt={`${bank.name} logo`}
              style={{ height: '48px', maxWidth: '150px', objectFit: 'contain' }}
              onError={(e) => e.target.style.display = 'none'}
            />
          ) : (
            <Building2 size={48} style={{ color: 'var(--text-primary)' }} />
          )}
          <h1 style={{ fontSize: '2rem', color: 'var(--text-primary)', margin: 0 }}>
            {bank.name}
          </h1>
        </div>

        {isScanned ? (
          <>
            <div style={{ marginBottom: '1.25rem' }}>
              <span style={{ fontSize: '4.5rem', fontWeight: 700, color: tierConfig.color, lineHeight: 1 }}>{qms}</span>
              <span style={{ fontSize: '1.5rem', color: 'var(--text-muted)', marginLeft: '4px' }}>/100</span>
            </div>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.5rem',
              background: tierConfig.bg, border: `1px solid ${tierConfig.color}40`,
              borderRadius: '24px', color: tierConfig.color, fontWeight: 600, fontSize: '1.05rem'
            }}>
              {/* Fallback to simple circle if tierConfig has emoji */}
              <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: tierConfig.color }}></div>
              {tierConfig.label}
            </div>
            {bank.tlsVersion && (
              <div style={{ marginTop: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem', fontFamily: 'var(--font-mono)', background: 'var(--bg-surface)', padding: '0.75rem', borderRadius: '8px', display: 'inline-block' }}>
                <span style={{ opacity: 0.8 }}>TLS:</span> <span style={{ color: 'var(--text-secondary)' }}>{bank.tlsVersion}</span> <span style={{ margin: '0 0.5rem', opacity: 0.5 }}>|</span>
                <span style={{ opacity: 0.8 }}>Key:</span> <span style={{ color: 'var(--text-secondary)' }}>{bank.keyInfo?.algorithm || '?'}-{bank.keyInfo?.size || '?'}</span> <span style={{ margin: '0 0.5rem', opacity: 0.5 }}>|</span>
                <span style={{ opacity: 0.8 }}>Cipher:</span> <span style={{ color: 'var(--text-secondary)' }}>{bank.cipherSuite || '?'}</span>
              </div>
            )}
          </>
        ) : (
          <div style={{ padding: '2rem', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>This bank hasn't been fully scanned yet.</p>
            <Link to="/enterprise" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: 'var(--accent-cyan)', color: '#000', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
              Run a full scan <ArrowLeft size={16} style={{ transform: 'rotate(180deg)' }} />
            </Link>
          </div>
        )}
      </div>

      {/* ============ WHAT THIS MEANS FOR YOU ============ */}
      {isScanned && !isQuantumSafe && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          style={{
            background: 'rgba(239, 68, 68, 0.04)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            borderRadius: '16px',
            padding: '1.75rem',
            marginBottom: '2rem',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.4)';
            e.currentTarget.style.boxShadow = '0 0 24px rgba(239, 68, 68, 0.12)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.2)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <AlertTriangle size={20} style={{ color: '#ef4444' }} />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              What This Means for You
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {[
              {
                text: `Your KYC documents (Aadhaar, PAN) encrypted today could be decrypted by ${risks.kyc.year || 2033}`,
                severity: risks.kyc.status === 'safe' ? 'low' : 'high',
              },
              {
                text: 'Loan agreements have a 20-year shelf life \u2014 maximum HNDL exposure window',
                severity: risks.loanDocs.status === 'safe' ? 'low' : 'high',
              },
              {
                text: 'Your UPI transactions are at risk if intercepted and stored now',
                severity: risks.upi.status === 'safe' ? 'low' : 'medium',
              },
              {
                text: 'Fixed deposit records and account statements could be exposed retroactively',
                severity: risks.fd.status === 'safe' ? 'low' : 'medium',
              },
            ].map((item, idx) => (
              <div key={idx} style={{
                display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                padding: '0.85rem 1rem', borderRadius: '10px',
                background: item.severity === 'high' ? 'rgba(239, 68, 68, 0.06)' : item.severity === 'medium' ? 'rgba(245, 158, 11, 0.06)' : 'rgba(0, 255, 148, 0.06)',
                border: `1px solid ${item.severity === 'high' ? 'rgba(239, 68, 68, 0.15)' : item.severity === 'medium' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(0, 255, 148, 0.15)'}`,
              }}>
                <div style={{
                  minWidth: '8px', height: '8px', borderRadius: '50%', marginTop: '6px',
                  background: item.severity === 'high' ? '#ef4444' : item.severity === 'medium' ? '#f59e0b' : '#00ff94',
                }} />
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.5 }}>
                  {item.text}
                </span>
              </div>
            ))}
          </div>

          <p style={{
            color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '1rem', fontStyle: 'italic',
            borderTop: '1px solid rgba(239, 68, 68, 0.1)', paddingTop: '0.85rem',
          }}>
            "Harvest Now, Decrypt Later" (HNDL) means adversaries can intercept encrypted data today and decrypt it once quantum computers are powerful enough.
          </p>
        </motion.div>
      )}

      {/* ============ DATA AT RISK VISUAL ============ */}
      {isScanned && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card-hover cyber-hover"
          style={{
            background: 'var(--bg-surface)',
            border: '2px solid var(--border-color)',
            borderRadius: '16px',
            padding: '1.75rem',
            marginBottom: '2rem',
            boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
            transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 180, 255, 0.2), inset 0 0 10px rgba(0, 180, 255, 0.05)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.2)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <ShieldAlert size={20} style={{ color: 'var(--accent-cyan)' }} />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Data at Risk Assessment
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            Personal data types and their quantum vulnerability based on encryption shelf life
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {dataAtRisk.map((item, idx) => {
              const IconComp = item.icon;
              const statusColor = item.status === 'safe' ? '#00ff94' : item.status === 'warning' ? '#f59e0b' : item.status === 'danger' ? '#ef4444' : '#6b7280';
              const statusLabel = item.status === 'safe' ? 'Protected' : item.status === 'warning' ? 'At Risk' : item.status === 'danger' ? 'Vulnerable' : 'Unknown';
              const statusBg = item.status === 'safe' ? 'rgba(0, 255, 148, 0.08)' : item.status === 'warning' ? 'rgba(245, 158, 11, 0.08)' : item.status === 'danger' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(107, 114, 128, 0.08)';

              return (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + idx * 0.07 }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto auto',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '1rem 1.15rem',
                    background: 'var(--bg-main)',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    transition: 'all 0.3s ease',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = `${statusColor}50`;
                    e.currentTarget.style.background = statusBg;
                    e.currentTarget.style.transform = 'translateX(4px)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                    e.currentTarget.style.background = 'var(--bg-main)';
                    e.currentTarget.style.transform = 'translateX(0)';
                  }}
                >
                  {/* Data type info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                    <div style={{
                      width: '36px', height: '36px', borderRadius: '10px',
                      background: statusBg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      <IconComp size={18} color={statusColor} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: 'var(--text-primary)', fontSize: '0.92rem', fontWeight: 500 }}>{item.label}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.sublabel}</div>
                    </div>
                  </div>

                  {/* Shelf life */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '0.3rem',
                    padding: '0.3rem 0.7rem', borderRadius: '6px',
                    background: 'var(--bg-surface)',
                    flexShrink: 0,
                  }}>
                    <Clock size={13} color="var(--text-muted)" />
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}>
                      {item.shelfLife}
                    </span>
                  </div>

                  {/* Risk indicator */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.35rem 0.75rem', borderRadius: '8px',
                    background: statusBg,
                    border: `1px solid ${statusColor}30`,
                    flexShrink: 0,
                  }}>
                    {item.status === 'safe' && <CheckCircle2 size={14} color="#00ff94" />}
                    {item.status === 'warning' && <AlertTriangle size={14} color="#f59e0b" />}
                    {item.status === 'danger' && <XCircle size={14} color="#ef4444" />}
                    {item.status === 'unknown' && <HelpCircle size={14} color="#6b7280" />}
                    <span style={{ color: statusColor, fontSize: '0.78rem', fontWeight: 600 }}>
                      {statusLabel}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* HNDL Status */}
      {hndlStatus && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem',
          padding: '1.25rem 1.5rem', marginBottom: '2.5rem', borderRadius: '12px',
          background: (hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 255, 148, 0.1)',
          border: `1px solid ${(hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? 'rgba(239, 68, 68, 0.3)' : 'rgba(0, 255, 148, 0.3)'}`
        }}>
          {(hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? <AlertTriangle size={20} color="#ef4444" /> : <CheckCircle2 size={20} color="#00ff94" />}
          <span style={{ color: (hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? '#ef4444' : '#00ff94', fontWeight: 600, fontSize: '0.95rem' }}>
            Harvest Now, Decrypt Later: {(hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? 'WINDOW OPEN \u2014 Data natively harvestable' : 'Securely Monitored'}
          </span>
        </div>
      )}

      {/* WHY THIS YEAR? */}
      {isScanned && risks.loanDocs.year && (
        <div style={{ background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '16px', padding: '1.75rem', marginBottom: '2.5rem', transition: 'all 0.3s ease' }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(245, 158, 11, 0.4)';
            e.currentTarget.style.background = 'rgba(245, 158, 11, 0.08)';
            e.currentTarget.style.boxShadow = '0 0 20px rgba(245, 158, 11, 0.15), inset 0 0 10px rgba(245, 158, 11, 0.05)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'rgba(245, 158, 11, 0.2)';
            e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)';
            e.currentTarget.style.boxShadow = 'none';
          }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <Info size={20} style={{ color: '#f59e0b' }} />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Understanding the Timeline ({risks.loanDocs.year})
            </h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '1.25rem' }}>
            {bank.name} handles critical long-term documentation such as home loan agreements.
            Currently, these documents are protected using encryption standards that quantum computers will eventually break.
            Regulatory bodies mandate the retention of these records for extended periods (typically 20 years).
          </p>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '1.25rem' }}>
            Advances in quantum computing by {risks.loanDocs.year + 3} could permit adversarial systems to digitally forge these signatures —
            rendering historic agreements legally questionable.
          </p>
          <div style={{ background: 'var(--bg-main)', padding: '1rem', borderRadius: '8px', borderLeft: `4px solid ${tierConfig.color}` }}>
            <span style={{ color: 'var(--text-primary)', fontWeight: 500, fontSize: '0.95rem' }}>
              Conclusion:
            </span>
            <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem', fontSize: '0.95rem' }}>
              Based on the detected TLS configuration ({bank.tlsVersion || 'unknown'}), this institution is {tier !== 'critical' && tier !== 'at-risk' && tier !== 'challenging' ? 'progressing well proactively' : 'currently trailing behind recommended post-quantum targets'}.
            </span>
          </div>
        </div>
      )}

      {/* ============ COMPARE WITH OTHER BANKS ============ */}
      {isScanned && totalBanks > 1 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '1.75rem',
            marginBottom: '2.5rem',
            transition: 'all 0.3s ease',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.boxShadow = '0 0 20px rgba(0, 180, 255, 0.12)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <Trophy size={20} style={{ color: 'var(--accent-cyan)' }} />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Compare with Other Banks
            </h2>
          </div>

          {/* Leaderboard position */}
          {leaderboardPosition > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              padding: '1rem', marginBottom: '1.5rem', borderRadius: '12px',
              background: 'var(--bg-main)', border: '1px solid var(--border-color)',
            }}>
              <span style={{
                fontSize: '2rem', fontWeight: 700,
                color: leaderboardPosition <= 3 ? '#00ff94' : leaderboardPosition <= Math.ceil(totalBanks / 2) ? '#f59e0b' : '#ef4444',
              }}>
                #{leaderboardPosition}
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
                of {totalBanks} banks scanned
              </span>
            </div>
          )}

          {/* Bar chart comparison */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* This bank's bar */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 500 }}>{bank.name}</span>
                <span style={{ color: tierConfig.color, fontSize: '0.9rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{qms}/100</span>
              </div>
              <div style={{ width: '100%', height: '28px', background: 'var(--bg-main)', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${qms}%` }}
                  transition={{ duration: 1, delay: 0.4, ease: 'easeOut' }}
                  style={{
                    height: '100%',
                    background: `linear-gradient(90deg, ${tierConfig.color}90, ${tierConfig.color})`,
                    borderRadius: '8px',
                    display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: '8px',
                  }}
                >
                  {qms >= 15 && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#000', fontFamily: 'var(--font-mono)' }}>
                      {qms}
                    </span>
                  )}
                </motion.div>
              </div>
            </div>

            {/* Industry average bar */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>Industry Average</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{industryAvgQms}/100</span>
              </div>
              <div style={{ width: '100%', height: '28px', background: 'var(--bg-main)', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${industryAvgQms}%` }}
                  transition={{ duration: 1, delay: 0.6, ease: 'easeOut' }}
                  style={{
                    height: '100%',
                    background: 'linear-gradient(90deg, rgba(107, 114, 128, 0.5), rgba(107, 114, 128, 0.8))',
                    borderRadius: '8px',
                    display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: '8px',
                  }}
                >
                  {industryAvgQms >= 15 && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#fff', fontFamily: 'var(--font-mono)' }}>
                      {industryAvgQms}
                    </span>
                  )}
                </motion.div>
              </div>
            </div>

            {/* Delta indicator */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              padding: '0.6rem', borderRadius: '8px',
              background: qms >= industryAvgQms ? 'rgba(0, 255, 148, 0.06)' : 'rgba(239, 68, 68, 0.06)',
              border: `1px solid ${qms >= industryAvgQms ? 'rgba(0, 255, 148, 0.15)' : 'rgba(239, 68, 68, 0.15)'}`,
            }}>
              <span style={{
                color: qms >= industryAvgQms ? '#00ff94' : '#ef4444',
                fontSize: '0.85rem', fontWeight: 600,
              }}>
                {qms >= industryAvgQms
                  ? `+${qms - industryAvgQms} points above industry average`
                  : `${industryAvgQms - qms} points below industry average`
                }
              </span>
            </div>
          </div>

          {/* Link to full leaderboard */}
          <div style={{ textAlign: 'center', marginTop: '1.25rem' }}>
            <Link to="/leaderboard" style={{
              color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.9rem',
              fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
            }}>
              View full leaderboard <ExternalLink size={14} />
            </Link>
          </div>
        </motion.div>
      )}

      {/* WHAT YOU CAN DO */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '1.75rem', marginBottom: '2.5rem', transition: 'all 0.3s ease' }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
          e.currentTarget.style.boxShadow = 'inset 0 0 10px rgba(0, 180, 255, 0.05)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-color)';
          e.currentTarget.style.boxShadow = 'none';
        }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          Recommended Actions
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
          <motion.button initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }}
            onClick={() => {
              const subject = encodeURIComponent(`Question about ${bank.name}'s quantum security readiness`);
              const body = encodeURIComponent(`Dear ${bank.name} Team,\n\nI am a customer concerned about quantum computing security. I recently learned that quantum computers may be able to break current banking encryption by 2030-2034.\n\nCould you please share information about:\n1. Your bank's plan for post-quantum cryptography migration\n2. Timeline for upgrading encryption on customer-facing services\n3. How long-term documents like loan agreements will be protected\n\nThank you for your time.\n\nBest regards`);
              window.open(`mailto:customercare@${bank.domain}?subject=${subject}&body=${body}`);
            }}
            className="cyber-btn"
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '1.5rem', background: 'rgba(0, 180, 255, 0.05)', border: '1px solid rgba(0, 180, 255, 0.2)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.23, 1, 0.320, 1)', color: 'var(--text-primary)' }}
            onMouseOver={e => {
              e.currentTarget.style.background = 'rgba(0, 180, 255, 0.12)';
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
              e.currentTarget.style.boxShadow = '0 8px 24px rgba(0, 180, 255, 0.2), inset 0 1px 1px rgba(0, 255, 148, 0.1)';
              e.currentTarget.style.transform = 'translateY(-4px)';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'rgba(0, 180, 255, 0.05)';
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.2)';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <Mail size={28} color="var(--accent-cyan)" />
            <span style={{ fontWeight: 500 }}>Write to {bank.name.split(' ')[0]}</span>
          </motion.button>
          <motion.button initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }}
            onClick={() => {
              const text = encodeURIComponent(`I just checked ${bank.name}'s quantum security score on CryptoPulse.\n\nScore: ${isScanned ? `${qms}/100` : 'Not yet scanned'} ${tierConfig.icon} ${tierConfig.label}\n${isScanned && risks.loanDocs.year ? `My loan documents could be at risk by ${risks.loanDocs.year}.` : ''}\n\nCheck your bank:\nhttps://cryptopulse.in/check/${bank.id}`);
              window.open(`https://wa.me/?text=${text}`, '_blank');
            }}
            className="cyber-btn"
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '1.5rem', background: 'rgba(37, 211, 102, 0.05)', border: '1px solid rgba(37, 211, 102, 0.2)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.23, 1, 0.320, 1)', color: 'var(--text-primary)' }}
            onMouseOver={e => {
              e.currentTarget.style.background = 'rgba(37, 211, 102, 0.12)';
              e.currentTarget.style.borderColor = 'rgba(37, 211, 102, 0.4)';
              e.currentTarget.style.boxShadow = '0 8px 24px rgba(37, 211, 102, 0.2), inset 0 1px 1px rgba(37, 211, 102, 0.1)';
              e.currentTarget.style.transform = 'translateY(-4px)';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'rgba(37, 211, 102, 0.05)';
              e.currentTarget.style.borderColor = 'rgba(37, 211, 102, 0.2)';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <Share2 size={28} color="#25D366" />
            <span style={{ fontWeight: 500 }}>Share on WhatsApp</span>
          </motion.button>
        </div>
      </div>

      {/* ============ SHARE THIS REPORT ============ */}
      {isScanned && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          style={{
            background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.04), rgba(139, 92, 246, 0.04))',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '1.75rem',
            marginBottom: '2.5rem',
            transition: 'all 0.3s ease',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(139, 92, 246, 0.3)';
            e.currentTarget.style.boxShadow = '0 0 20px rgba(139, 92, 246, 0.1)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <Share2 size={20} style={{ color: '#8b5cf6' }} />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Share This Report
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            Help raise awareness about quantum readiness in Indian banking
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
            {/* Twitter / X */}
            <button
              onClick={() => {
                const text = encodeURIComponent(`${shareText} ${shareUrl}`);
                window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
              }}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
                padding: '1rem 0.5rem', background: 'rgba(29, 161, 242, 0.06)', border: '1px solid rgba(29, 161, 242, 0.2)',
                borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)', transition: 'all 0.2s ease',
              }}
              onMouseOver={e => { e.currentTarget.style.background = 'rgba(29, 161, 242, 0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseOut={e => { e.currentTarget.style.background = 'rgba(29, 161, 242, 0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              <span style={{ fontSize: '1.2rem', fontWeight: 700 }}>X</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Twitter</span>
            </button>

            {/* LinkedIn */}
            <button
              onClick={() => {
                const url = encodeURIComponent(shareUrl);
                window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${url}`, '_blank');
              }}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
                padding: '1rem 0.5rem', background: 'rgba(10, 102, 194, 0.06)', border: '1px solid rgba(10, 102, 194, 0.2)',
                borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)', transition: 'all 0.2s ease',
              }}
              onMouseOver={e => { e.currentTarget.style.background = 'rgba(10, 102, 194, 0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseOut={e => { e.currentTarget.style.background = 'rgba(10, 102, 194, 0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0A66C2' }}>in</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>LinkedIn</span>
            </button>

            {/* WhatsApp */}
            <button
              onClick={() => {
                const text = encodeURIComponent(`${shareText} ${shareUrl}`);
                window.open(`https://wa.me/?text=${text}`, '_blank');
              }}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
                padding: '1rem 0.5rem', background: 'rgba(37, 211, 102, 0.06)', border: '1px solid rgba(37, 211, 102, 0.2)',
                borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)', transition: 'all 0.2s ease',
              }}
              onMouseOver={e => { e.currentTarget.style.background = 'rgba(37, 211, 102, 0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseOut={e => { e.currentTarget.style.background = 'rgba(37, 211, 102, 0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              <Share2 size={18} color="#25D366" />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>WhatsApp</span>
            </button>

            {/* Copy Link */}
            <button
              onClick={handleCopyLink}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
                padding: '1rem 0.5rem', background: copied ? 'rgba(0, 255, 148, 0.1)' : 'rgba(139, 92, 246, 0.06)',
                border: `1px solid ${copied ? 'rgba(0, 255, 148, 0.3)' : 'rgba(139, 92, 246, 0.2)'}`,
                borderRadius: '10px', cursor: 'pointer', color: 'var(--text-primary)', transition: 'all 0.2s ease',
              }}
              onMouseOver={e => { if (!copied) { e.currentTarget.style.background = 'rgba(139, 92, 246, 0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; } }}
              onMouseOut={e => { if (!copied) { e.currentTarget.style.background = 'rgba(139, 92, 246, 0.06)'; e.currentTarget.style.transform = 'translateY(0)'; } }}
            >
              {copied ? <CheckCircle2 size={18} color="#00ff94" /> : <Copy size={18} color="#8b5cf6" />}
              <span style={{ fontSize: '0.72rem', color: copied ? '#00ff94' : 'var(--text-muted)' }}>
                {copied ? 'Copied!' : 'Copy Link'}
              </span>
            </button>
          </div>
        </motion.div>
      )}

      {/* TRACK PROGRESS */}
      <div style={{ background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.05), rgba(0, 255, 148, 0.05))', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '1.75rem', marginBottom: '3rem', transition: 'all 0.3s ease' }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
          e.currentTarget.style.boxShadow = 'inset 0 0 20px rgba(0, 180, 255, 0.08), 0 0 20px rgba(0, 180, 255, 0.1)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-color)';
          e.currentTarget.style.boxShadow = 'none';
        }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Bell size={20} style={{ color: 'var(--accent-cyan)' }} />
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            Track Progress
          </h2>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '1.5rem' }}>
          Receive an automated notification when {bank.name.split(' ')[0]}'s cryptographic posture improves.
        </p>
        {!alertSet ? (
          <form onSubmit={handleSetAlert} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <input type="email" placeholder="Enter your email address" value={email} onChange={(e) => setEmail(e.target.value)}
              style={{ flex: '1 1 200px', padding: '0.85rem 1.25rem', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '0.95rem' }}
              required />
            <button type="submit" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1.5rem', background: 'var(--text-primary)', border: 'none', borderRadius: '8px', color: 'var(--bg-main)', fontWeight: 600, cursor: 'pointer' }}>
              Subscribe
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '1.25rem', background: 'rgba(0, 255, 148, 0.1)', borderRadius: '8px', color: '#00ff94', border: '1px solid rgba(0, 255, 148, 0.2)' }}>
            <CheckCircle2 size={20} /> Alert configuration saved. You will be notified of any updates.
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center' }}>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1.75rem', color: 'var(--text-primary)', background: 'var(--bg-surface)', textDecoration: 'none', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.95rem', fontWeight: 500 }}>
          <Building2 size={18} /> Evaluate Another Institution
        </Link>
      </div>
    </motion.div>
  );
}
