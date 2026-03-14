import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { fetchTierConfig, getTierFromQms, getTierDisplay } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import { 
  ShieldCheck, 
  ShieldAlert, 
  HelpCircle,
  Search,
  ArrowLeft,
  Mail,
  Share2,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Info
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
    fetchBank();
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

      {/* WHAT THIS MEANS FOR YOUR MONEY */}
      {isScanned && (
        <div className="card-hover cyber-hover" style={{ background: 'var(--bg-surface)', border: '2px solid var(--border-color)', borderRadius: '16px', padding: '1.75rem', marginBottom: '2rem', boxShadow: '0 4px 20px rgba(0,0,0,0.2)', transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 180, 255, 0.2), inset 0 0 10px rgba(0, 180, 255, 0.05)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.2)';
          }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <ShieldCheck size={20} style={{ color: 'var(--accent-cyan)' }} />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Your Information Security Posture
            </h2>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {[
              { label: 'Your money today', ...risks.moneyToday },
              { label: 'Your UPI transactions', ...risks.upi },
              { label: 'Your home loan documents', ...risks.loanDocs },
              { label: 'Your Aadhaar-linked KYC', ...risks.kyc },
              { label: 'Your fixed deposits', ...risks.fd },
            ].map((item, idx) => (
              <motion.div key={item.label} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.1 }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'var(--bg-main)', borderRadius: '12px', border: '1px solid var(--border-color)', transition: 'all 0.3s ease', cursor: 'pointer' }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.4)';
                  e.currentTarget.style.background = 'rgba(0, 180, 255, 0.04)';
                  e.currentTarget.style.boxShadow = 'inset 0 0 10px rgba(0, 180, 255, 0.1), 0 0 12px rgba(0, 180, 255, 0.12)';
                  e.currentTarget.style.transform = 'translateX(4px)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border-color)';
                  e.currentTarget.style.background = 'var(--bg-main)';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.transform = 'translateX(0)';
                }}>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem', fontWeight: 500 }}>{item.label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {item.status === 'safe' && <CheckCircle2 size={18} color="#00ff94" />}
                  {item.status === 'warning' && <AlertTriangle size={18} color="#f59e0b" />}
                  {(item.status === 'danger' || item.status === 'unknown') && <ShieldAlert size={18} color={item.status === 'danger' ? '#ef4444' : '#6b7280'} />}
                  <span style={{ color: item.status === 'safe' ? '#00ff94' : item.status === 'warning' ? '#f59e0b' : item.status === 'danger' ? '#ef4444' : '#6b7280', fontSize: '0.9rem', fontWeight: 600 }}>
                    {item.year ? `At risk from ${item.year}` : item.status === 'safe' ? 'Safe and protected' : 'Status Unknown'}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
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
            Harvest Now, Decrypt Later: {(hndlStatus === 'OPEN' || hndlStatus === 'CRITICAL') ? 'WINDOW OPEN — Data natively harvestable' : 'Securely Monitored'}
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
