import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';

const API_BASE = 'http://127.0.0.1:8000';

const TIER_CONFIG = {
  'migration-ready': { color: '#00ff94', label: 'Migration-Ready', desc: 'Ready for PQC transition', bgClass: 'rgba(0, 255, 148, 0.1)' },
  'moderate': { color: '#f59e0b', label: 'Moderate', desc: 'Migration needs moderate work', bgClass: 'rgba(245, 158, 11, 0.1)' },
  'challenging': { color: '#f97316', label: 'Challenging', desc: 'Migration needs significant work', bgClass: 'rgba(249, 115, 22, 0.1)' },
  'at-risk': { color: '#ef4444', label: 'At Risk', desc: 'Migration needs major work', bgClass: 'rgba(239, 68, 68, 0.1)' },
  'critical': { color: '#dc2626', label: 'Critical', desc: 'Immediate action required', bgClass: 'rgba(220, 38, 38, 0.1)' },
  'pending': { color: '#6b7280', label: 'Not Scanned', desc: 'Awaiting scan', bgClass: 'rgba(107, 114, 128, 0.1)' },
  'unknown': { color: '#6b7280', label: 'Unknown', desc: 'Scan failed', bgClass: 'rgba(107, 114, 128, 0.1)' },
};

function getTierFromQms(qms) {
  if (qms === null || qms === undefined) return 'pending';
  if (qms >= 80) return 'migration-ready';
  if (qms >= 60) return 'moderate';
  if (qms >= 40) return 'challenging';
  if (qms >= 20) return 'at-risk';
  return 'critical';
}

function getRiskTimelines(qms) {
  if (qms === null || qms === undefined) {
    return {
      moneyToday: { status: 'unknown', icon: '❓', year: null },
      upi: { status: 'unknown', icon: '❓', year: null },
      loanDocs: { status: 'unknown', icon: '❓', year: null },
      kyc: { status: 'unknown', icon: '❓', year: null },
      fd: { status: 'unknown', icon: '❓', year: null },
    };
  }
  if (qms >= 70) {
    return {
      moneyToday: { status: 'safe', icon: '✅', year: null },
      upi: { status: 'safe', icon: '✅', year: 2033 },
      loanDocs: { status: 'warning', icon: '⚠️', year: 2031 },
      kyc: { status: 'warning', icon: '⚠️', year: 2032 },
      fd: { status: 'safe', icon: '✅', year: 2033 },
    };
  } else if (qms >= 50) {
    return {
      moneyToday: { status: 'safe', icon: '✅', year: null },
      upi: { status: 'warning', icon: '⚠️', year: 2031 },
      loanDocs: { status: 'danger', icon: '⛔', year: 2029 },
      kyc: { status: 'warning', icon: '⚠️', year: 2031 },
      fd: { status: 'warning', icon: '⚠️', year: 2031 },
    };
  } else if (qms >= 30) {
    return {
      moneyToday: { status: 'safe', icon: '✅', year: null },
      upi: { status: 'warning', icon: '⚠️', year: 2030 },
      loanDocs: { status: 'danger', icon: '⛔', year: 2028 },
      kyc: { status: 'warning', icon: '⚠️', year: 2030 },
      fd: { status: 'warning', icon: '⚠️', year: 2030 },
    };
  } else {
    return {
      moneyToday: { status: 'safe', icon: '✅', year: null },
      upi: { status: 'danger', icon: '⛔', year: 2029 },
      loanDocs: { status: 'danger', icon: '⛔', year: 2027 },
      kyc: { status: 'danger', icon: '⛔', year: 2029 },
      fd: { status: 'danger', icon: '⛔', year: 2029 },
    };
  }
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
      } catch (err) {
        setError('Could not connect to backend server. Make sure it is running on port 8000.');
      } finally {
        setLoading(false);
      }
    };
    fetchBank();
  }, [bankId]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)' }}>
          <div style={{ marginBottom: '1rem', fontSize: '1.5rem' }}>🔍</div>
          Scanning {bankId}'s TLS configuration...
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
            Performing real TLS handshake via backend
          </div>
        </div>
      </div>
    );
  }

  if (error || !bank) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem' }}>Bank not found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{error || 'We don\'t have data for this bank yet.'}</p>
        <Link to="/" style={{ color: 'var(--accent-cyan)' }}>← Check another bank</Link>
      </div>
    );
  }

  const qms = bank.bankQms;
  const tier = bank.tier && bank.tier !== 'pending' && bank.tier !== 'unknown' ? bank.tier : getTierFromQms(qms);
  const tierConfig = TIER_CONFIG[tier] || TIER_CONFIG.pending;
  const risks = getRiskTimelines(qms);
  const isScanned = qms !== null && qms !== undefined;

  const handleShare = () => {
    const text = `I just checked ${bank.name}'s quantum security score on CryptoPulse.\n\nScore: ${isScanned ? `${qms}/100` : 'Not yet scanned'} ${tier === 'critical' ? '⛔' : tier === 'at-risk' ? '🔴' : '🟡'} ${tierConfig.label}\n${isScanned ? `My loan documents could be at risk by ${risks.loanDocs.year || '?'}.` : ''}\n\nCheck your bank 👇\nhttps://cryptopulse.in/check/${bank.id}`;
    if (navigator.share) {
      navigator.share({ text });
    } else {
      navigator.clipboard.writeText(text);
      alert('Copied to clipboard!');
    }
  };

  const handleSetAlert = async (e) => {
    e.preventDefault();
    if (email) {
      try {
        await fetch(`${API_BASE}/api/alerts/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, bankId: bank.id, domain: bank.domain })
        });
      } catch (err) { /* continue anyway */ }
      setAlertSet(true);
    }
  };

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '720px' }}>
      <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem', display: 'inline-block', marginBottom: '2rem' }}>
        ← Back to all banks
      </Link>

      {/* Source Badge */}
      {bank.source && (
        <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
          <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', padding: '4px 10px', borderRadius: '12px', background: 'rgba(0, 255, 148, 0.1)', color: '#00ff94', border: '1px solid rgba(0, 255, 148, 0.25)' }}>
            Source: {bank.source === 'quick_scan' ? 'Live TLS Handshake' : bank.source === 'real_scan' ? 'Full Scan' : bank.source}
          </span>
        </div>
      )}

      {/* Bank Header */}
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          🏦 {bank.name}
        </h1>

        {isScanned ? (
          <>
            <div style={{ marginBottom: '1rem' }}>
              <span style={{ fontSize: '4rem', fontWeight: 700, color: tierConfig.color, lineHeight: 1 }}>{qms}</span>
              <span style={{ fontSize: '1.5rem', color: 'var(--text-muted)', marginLeft: '4px' }}>/100</span>
            </div>
            <div style={{
              display: 'inline-flex', alignItems: 'center', padding: '0.5rem 1.25rem',
              background: tierConfig.bgClass, border: `1px solid ${tierConfig.color}40`,
              borderRadius: '20px', color: tierConfig.color, fontWeight: 600, fontSize: '1rem'
            }}>
              {tier === 'critical' ? '⛔' : tier === 'at-risk' ? '🔴' : tier === 'moderate' ? '🟡' : '🟠'} {tierConfig.label} — {tierConfig.desc}
            </div>
            {bank.tlsVersion && (
              <div style={{ marginTop: '1rem', color: 'var(--text-muted)', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
                TLS: {bank.tlsVersion} · Key: {bank.keyInfo?.algorithm || '?'}-{bank.keyInfo?.size || '?'} · Cipher: {bank.cipherSuite || '?'}
              </div>
            )}
          </>
        ) : (
          <div style={{ padding: '2rem', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <p style={{ color: 'var(--text-secondary)' }}>This bank hasn't been fully scanned yet.</p>
            <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontWeight: 500 }}>
              Run a full scan →
            </Link>
          </div>
        )}
      </div>

      {/* WHAT THIS MEANS FOR YOUR MONEY */}
      {isScanned && (
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
            What this means for your money
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {[
              { label: 'Your money today', ...risks.moneyToday },
              { label: 'Your UPI transactions', ...risks.upi },
              { label: 'Your home loan documents', ...risks.loanDocs },
              { label: 'Your Aadhaar-linked KYC', ...risks.kyc },
              { label: 'Your fixed deposits', ...risks.fd },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>{item.label}</span>
                <span style={{ color: item.status === 'safe' ? '#00ff94' : item.status === 'warning' ? '#f59e0b' : '#ef4444', fontSize: '0.9rem', fontWeight: 500 }}>
                  {item.icon} {item.year ? `At risk from ${item.year}` : item.status === 'safe' ? 'Safe and protected' : 'Unknown'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HNDL Status */}
      {bank.hndlStatus && (
        <div style={{
          padding: '1rem 1.5rem', marginBottom: '2rem', borderRadius: '8px',
          background: bank.hndlStatus === 'OPEN' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 255, 148, 0.1)',
          border: `1px solid ${bank.hndlStatus === 'OPEN' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(0, 255, 148, 0.3)'}`,
          textAlign: 'center'
        }}>
          <span style={{ color: bank.hndlStatus === 'OPEN' ? '#ef4444' : '#00ff94', fontWeight: 600, fontSize: '0.9rem' }}>
            Harvest Now, Decrypt Later: {bank.hndlStatus === 'OPEN' ? '⛔ WINDOW OPEN — Data harvestable now' : '✅ Monitored'}
          </span>
        </div>
      )}

      {/* WHY THIS YEAR? */}
      {isScanned && risks.loanDocs.year && (
        <div style={{ background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>
            Why {risks.loanDocs.year}?
          </h2>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '1rem' }}>
            {bank.name} holds your home loan agreement with a digital signature. 
            That signature uses encryption that quantum computers will break. 
            The RBI requires {bank.name} to keep that document for 20 years.
          </p>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '1rem' }}>
            A quantum computer in {risks.loanDocs.year + 3} could forge that signature — 
            making your loan agreement legally questionable.
          </p>
          <p style={{ color: tierConfig.color, fontWeight: 500, fontSize: '0.95rem' }}>
            Based on their current TLS configuration ({bank.tlsVersion || 'unknown'}), they are {qms >= 60 ? 'making progress' : 'not on track'}.
          </p>
        </div>
      )}

      {/* WHAT YOU CAN DO */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          What you can do
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
          <button
            onClick={() => {
              const subject = encodeURIComponent(`Question about ${bank.name}'s quantum security readiness`);
              const body = encodeURIComponent(`Dear ${bank.name} Team,\n\nI am a customer concerned about quantum computing security. I recently learned that quantum computers may be able to break current banking encryption by 2030-2034.\n\nCould you please share information about:\n1. Your bank's plan for post-quantum cryptography migration\n2. Timeline for upgrading encryption on customer-facing services\n3. How long-term documents like loan agreements will be protected\n\nThank you for your time.\n\nBest regards`);
              window.open(`mailto:customercare@${bank.domain}?subject=${subject}&body=${body}`);
            }}
            style={{ padding: '1rem', background: 'rgba(0, 180, 255, 0.1)', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '8px', cursor: 'pointer', textAlign: 'center', color: 'var(--text-primary)' }}
          >
            <span style={{ fontSize: '1.5rem', display: 'block', marginBottom: '0.5rem' }}>📧</span>
            <span style={{ fontWeight: 500 }}>Write to {bank.name.split(' ')[0]}</span>
          </button>
          <button onClick={handleShare} style={{ padding: '1rem', background: 'rgba(0, 255, 148, 0.1)', border: '1px solid rgba(0, 255, 148, 0.3)', borderRadius: '8px', cursor: 'pointer', textAlign: 'center', color: 'var(--text-primary)' }}>
            <span style={{ fontSize: '1.5rem', display: 'block', marginBottom: '0.5rem' }}>📤</span>
            <span style={{ fontWeight: 500 }}>Share this</span>
          </button>
        </div>
      </div>

      {/* TRACK PROGRESS */}
      <div style={{ background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.08), rgba(0, 255, 148, 0.05))', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
          🔔 Track {bank.name.split(' ')[0]}'s progress
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
          Get notified when their security score changes.
        </p>
        {!alertSet ? (
          <form onSubmit={handleSetAlert} style={{ display: 'flex', gap: '0.75rem' }}>
            <input type="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)}
              style={{ flex: 1, padding: '0.75rem 1rem', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '0.9rem' }}
              required />
            <button type="submit" style={{ padding: '0.75rem 1.5rem', background: 'var(--accent-cyan)', border: 'none', borderRadius: '8px', color: '#000', fontWeight: 600, cursor: 'pointer' }}>
              Set Alert
            </button>
          </form>
        ) : (
          <div style={{ padding: '1rem', background: 'rgba(0, 255, 148, 0.1)', borderRadius: '8px', color: '#00ff94' }}>
            ✅ Alert set! We'll notify you when {bank.name.split(' ')[0]}'s score changes.
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center' }}>
        <Link to="/" style={{ display: 'inline-block', padding: '0.75rem 1.5rem', color: 'var(--accent-cyan)', textDecoration: 'none', border: '1px solid rgba(0, 180, 255, 0.3)', borderRadius: '8px', fontSize: '0.9rem' }}>
          🏦 Check another bank
        </Link>
      </div>

      <div style={{ marginTop: '3rem', padding: '1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          Want the full technical breakdown with ecosystem graph?
        </p>
        <Link to="/enterprise" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontWeight: 500 }}>
          View technical scan report →
        </Link>
      </div>
    </div>
  );
}
