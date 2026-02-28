import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000';

const TIER_CONFIG = {
  'migration-ready': { color: '#00ff94', label: '🟢 Migration-Ready', bg: 'rgba(0, 255, 148, 0.1)' },
  'moderate': { color: '#f59e0b', label: '🟡 Moderate', bg: 'rgba(245, 158, 11, 0.1)' },
  'challenging': { color: '#f97316', label: '🟠 Challenging', bg: 'rgba(249, 115, 22, 0.1)' },
  'at-risk': { color: '#ef4444', label: '🔴 At Risk', bg: 'rgba(239, 68, 68, 0.1)' },
  'critical': { color: '#dc2626', label: '⛔ Critical', bg: 'rgba(220, 38, 38, 0.1)' },
  'pending': { color: '#6b7280', label: '⏳ Pending', bg: 'rgba(107, 114, 128, 0.1)' },
  'unknown': { color: '#6b7280', label: '⏳ Pending', bg: 'rgba(107, 114, 128, 0.1)' },
};

function getTierFromQms(qms) {
  if (qms === null || qms === undefined) return 'pending';
  if (qms >= 80) return 'migration-ready';
  if (qms >= 60) return 'moderate';
  if (qms >= 40) return 'challenging';
  if (qms >= 20) return 'at-risk';
  return 'critical';
}

export default function CitizenHome() {
  const [selectedBank, setSelectedBank] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [banks, setBanks] = useState([]);
  const [industryAverage, setIndustryAverage] = useState({ bankQms: null, ecosystemQms: null });
  const [totalScanned, setTotalScanned] = useState(0);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchBanks = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/banks`);
        if (response.ok) {
          const data = await response.json();
          setBanks(data.banks || []);
          setIndustryAverage(data.industryAverage || {});
          setTotalScanned(data.totalScanned || 0);
        }
      } catch (err) {
        console.error('Failed to fetch bank data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBanks();
  }, []);

  const handleBankSelect = (bankId) => {
    setSelectedBank(bankId);
    setIsDropdownOpen(false);
    navigate(`/check/${bankId}`);
  };

  const popularBanks = banks.slice(0, 5);
  const leaderboardBanks = [...banks]
    .filter(b => b.scanned)
    .sort((a, b) => (b.bankQms || 0) - (a.bankQms || 0))
    .slice(0, 5);

  return (
    <div className="container" style={{ padding: '3rem 24px', minHeight: 'calc(100vh - 160px)' }}>
      <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 4rem' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '2rem',
          padding: '6px 16px', background: 'rgba(0, 255, 148, 0.08)', border: '1px solid rgba(0, 255, 148, 0.25)',
          borderRadius: '20px', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#00ff94',
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00ff94', boxShadow: '0 0 8px #00ff94' }}></span>
          {loading ? 'Connecting to scanner...' : `${totalScanned} banks scanned · ${banks.length} tracked · Live data from real TLS handshakes`}
        </div>

        <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 700, marginBottom: '1.5rem', lineHeight: 1.2, color: 'var(--text-primary)' }}>
          Is your bank protecting your money from{' '}
          <span style={{ color: 'var(--accent-cyan)' }}>tomorrow's threats?</span>
        </h1>

        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '560px', margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
          Quantum computers will break today's banking encryption by 2030–2034. 
          Your loan documents, your KYC data, your OTP — all at risk. 
          We scan real TLS handshakes and tell you exactly how prepared your bank is.
        </p>

        <div style={{ position: 'relative', maxWidth: '480px', margin: '0 auto 1.5rem' }}>
          <div onClick={() => setIsDropdownOpen(!isDropdownOpen)} style={{
            padding: '1rem 1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
            borderRadius: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', fontSize: '1rem',
            color: selectedBank ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}>
            <span>{selectedBank ? banks.find(b => b.id === selectedBank)?.name : 'Select your bank'}</span>
            <span style={{ fontSize: '0.8rem' }}>▼</span>
          </div>
          {isDropdownOpen && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px',
              background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px',
              maxHeight: '300px', overflowY: 'auto', zIndex: 100,
            }}>
              {banks.map(bank => {
                const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
                const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG.pending;
                return (
                  <div key={bank.id} onClick={() => handleBankSelect(bank.id)} style={{
                    padding: '0.875rem 1.5rem', cursor: 'pointer', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center',
                    borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <span style={{ color: 'var(--text-primary)' }}>🏦 {bank.name}</span>
                    <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', background: tierCfg.bg, color: tierCfg.color }}>
                      {bank.bankQms != null ? `${bank.bankQms}/100` : 'Not scanned'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginRight: '0.5rem' }}>Popular:</span>
          {popularBanks.map(bank => (
            <button key={bank.id} onClick={() => handleBankSelect(bank.id)} style={{
              padding: '6px 14px', background: 'rgba(0, 180, 255, 0.08)', border: '1px solid rgba(0, 180, 255, 0.2)',
              borderRadius: '16px', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.85rem',
            }}>
              {bank.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div style={{ width: '100%', maxWidth: '720px', margin: '0 auto 3rem', borderBottom: '1px solid var(--border-color)', position: 'relative' }}>
        <div style={{ position: 'absolute', top: '-1px', left: '50%', transform: 'translateX(-50%)', width: '100px', height: '1px', background: 'linear-gradient(90deg, transparent, var(--accent-cyan), transparent)' }}></div>
      </div>

      <div style={{ maxWidth: '720px', margin: '0 auto 4rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
          How India's banks rank
        </h2>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
          {leaderboardBanks.length > 0 ? leaderboardBanks.map((bank, index) => {
            const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
            const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG.pending;
            return (
              <div key={bank.id} onClick={() => handleBankSelect(bank.id)} style={{
                padding: '1rem 1.5rem', display: 'grid', gridTemplateColumns: '40px 1fr auto auto',
                alignItems: 'center', gap: '1rem',
                borderBottom: index < leaderboardBanks.length - 1 ? '1px solid var(--border-color)' : 'none',
                cursor: 'pointer', transition: 'background 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>#{index + 1}</span>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>🏦 {bank.name}</span>
                <div style={{ width: '100px', height: '8px', background: 'var(--bg-main)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${bank.bankQms || 0}%`, height: '100%', background: tierCfg.color, borderRadius: '4px' }}></div>
                </div>
                <span style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: tierCfg.color, minWidth: '100px', textAlign: 'right' }}>
                  {bank.bankQms || '—'} {tierCfg.label}
                </span>
              </div>
            );
          }) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              {loading ? 'Loading...' : 'No banks scanned yet. Run scans from the Enterprise portal to populate the leaderboard with real data.'}
            </div>
          )}
          <Link to="/leaderboard" style={{ display: 'block', padding: '1rem 1.5rem', textAlign: 'center', color: 'var(--accent-cyan)', textDecoration: 'none', background: 'rgba(0, 180, 255, 0.05)', fontSize: '0.9rem' }}>
            See full leaderboard →
          </Link>
        </div>

        <div style={{ marginTop: '1.5rem', padding: '1rem 1.5rem', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.25rem' }}>⚠️</span>
          <div>
            <span style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>Industry average: </span>
            <span style={{ color: '#f59e0b', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              {industryAverage.bankQms != null ? `${industryAverage.bankQms}/100` : 'Scan banks to calculate'}
            </span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', display: 'block', marginTop: '4px' }}>
              {totalScanned === 0 ? 'Run enterprise scans to build the live index.' : `Based on real TLS scans of ${totalScanned} banks.`}
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', maxWidth: '900px', margin: '0 auto 4rem' }}>
        {[
          { icon: '🔒', title: 'The threat', desc: 'Quantum computers will break banking encryption by 2030–2034. India\'s banks are not ready.' },
          { icon: '📊', title: 'The score', desc: 'We measure how hard migration will be — not just if you\'re vulnerable. That\'s the gap no one else fills.' },
          { icon: '⚡', title: 'The risk', desc: 'Your data is being collected right now. Quantum computers will read it later. This is called Harvest Now, Decrypt Later.' },
        ].map(card => (
          <div key={card.title} style={{ padding: '1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>{card.icon}</div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>{card.title}</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{card.desc}</p>
          </div>
        ))}
      </div>

      <div style={{ textAlign: 'center', padding: '2.5rem', background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.08), rgba(0, 255, 148, 0.05))', border: '1px solid var(--border-color)', borderRadius: '16px', maxWidth: '600px', margin: '0 auto' }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Work at a bank? Run a full security scan.
        </h3>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
          Get your bank's complete quantum migration complexity score, ecosystem risk map, and CBOM — in 65 seconds.
        </p>
        <Link to="/enterprise" style={{ display: 'inline-block', padding: '0.875rem 2rem', background: 'var(--accent-cyan)', color: '#000', textDecoration: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '0.95rem' }}>
          For Banks →
        </Link>
      </div>
    </div>
  );
}
