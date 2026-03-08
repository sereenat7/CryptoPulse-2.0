import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { fetchTierConfig, getTierFromQms, getTierDisplay } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import { ChevronDown, Building2, ArrowRight, AlertTriangle, ShieldAlert, BarChart3, Zap } from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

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
    fetchTierConfig();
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
      <div className="cyber-hover" style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 4rem', paddingBottom: '2rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '2rem',
          padding: '6px 16px', background: 'rgba(0, 255, 148, 0.08)', border: '1px solid rgba(0, 255, 148, 0.25)',
          borderRadius: '20px', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#00ff94',
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00ff94', boxShadow: '0 0 8px #00ff94' }}></span>
          {loading ? 'Connecting to scanner...' : `${totalScanned} banks scanned · ${banks.length} tracked · Live data from real TLS handshakes`}
        </div>

        <h1 className="glow-hover" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 700, marginBottom: '1.5rem', lineHeight: 1.2, color: 'var(--text-primary)' }}>
          Is your bank protecting your money from{' '}
          <span style={{ color: 'var(--accent-cyan)' }}>tomorrow's threats?</span>
        </h1>

        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '560px', margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
          Quantum computers will break today's banking encryption by 2030–2034. 
          Your loan documents, your KYC data, your OTP — all at risk. 
          We scan real TLS handshakes and tell you exactly how prepared your bank is.
        </p>

        <div style={{ position: 'relative', maxWidth: '480px', margin: '0 auto 1.5rem' }}>
          <div className="cyber-input" onClick={() => setIsDropdownOpen(!isDropdownOpen)} style={{
            padding: '1rem 1.5rem', background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.2)',
            borderRadius: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', fontSize: '1rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
            color: selectedBank ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}>
            <span>{selectedBank ? banks.find(b => b.id === selectedBank)?.name : 'Select your bank'}</span>
            <ChevronDown size={18} style={{ color: 'var(--text-muted)', transition: 'transform 0.2s', transform: isDropdownOpen ? 'rotate(180deg)' : 'none' }} />
          </div>
          {isDropdownOpen && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px',
              background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px',
              maxHeight: '300px', overflowY: 'auto', zIndex: 100,
              boxShadow: '0 4px 20px rgba(0,0,0,0.5)'
            }}>
              {banks.map(bank => {
                const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
                const tierCfg = getTierDisplay(tier);
                return (
                  <div key={bank.id} onClick={() => handleBankSelect(bank.id)} style={{
                    padding: '1rem 1.5rem', cursor: 'pointer', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center',
                    borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <span style={{ color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {getBankLogoPath(bank.name) ? (
                        <img
                          src={getBankLogoPath(bank.name)}
                          alt={`${bank.name} logo`}
                          style={{ height: '20px', maxWidth: '60px', objectFit: 'contain' }}
                          onError={(e) => e.target.style.display = 'none'}
                        />
                      ) : (
                        <Building2 size={16} color="var(--accent-cyan)" />
                      )}
                      {bank.name}
                    </span>
                    <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '6px', background: tierCfg.bg, color: tierCfg.color, fontWeight: 500 }}>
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
        <motion.div style={{ background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '12px', overflow: 'hidden' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, staggerChildren: 0.05 }}>
          {leaderboardBanks.length > 0 ? leaderboardBanks.map((bank, index) => {
            const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
            const tierCfg = getTierDisplay(tier);
            return (
              <motion.div key={bank.id} onClick={() => handleBankSelect(bank.id)} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05 }} style={{
                padding: '1rem 1.5rem', display: 'grid', gridTemplateColumns: '40px 1fr auto auto',
                alignItems: 'center', gap: '1rem',
                borderBottom: index < leaderboardBanks.length - 1 ? '1px solid var(--border-color)' : 'none',
                cursor: 'pointer', transition: 'background 0.15s, border-left 0.3s, box-shadow 0.3s',
                borderLeft: '3px solid transparent',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-surface-hover)'; e.currentTarget.style.borderLeft = '3px solid var(--accent-cyan)'; e.currentTarget.style.boxShadow = '0 0 20px rgba(0, 180, 255, 0.2)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderLeft = '3px solid transparent'; e.currentTarget.style.boxShadow = 'none'; }}
              >
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>#{index + 1}</span>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  {getBankLogoPath(bank.name) ? (
                    <img
                      src={getBankLogoPath(bank.name)}
                      alt={`${bank.name} logo`}
                      style={{ height: '24px', maxWidth: '70px', objectFit: 'contain', flexShrink: 0 }}
                      onError={(e) => e.target.style.display = 'none'}
                    />
                  ) : (
                    <Building2 size={16} style={{ color: 'var(--accent-cyan)', opacity: 0.7 }} />
                  )}
                  {bank.name}
                </span>
                <div style={{ width: '100px', height: '8px', background: 'var(--bg-main)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${bank.bankQms || 0}%`, height: '100%', background: tierCfg.color, borderRadius: '4px' }}></div>
                </div>
                <span style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: tierCfg.color, minWidth: '100px', textAlign: 'right' }}>
                  {bank.bankQms || '—'} {tierCfg.label}
                </span>
              </motion.div>
            );
          }) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              {loading ? 'Loading...' : 'No banks scanned yet. Run scans from the Enterprise portal to populate the leaderboard with real data.'}
            </div>
          )}
          <Link to="/leaderboard" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem', padding: '1rem 1.5rem', textAlign: 'center', color: 'var(--accent-cyan)', textDecoration: 'none', background: 'rgba(0, 180, 255, 0.05)', fontSize: '0.9rem', fontWeight: 500 }}>
            See full leaderboard <ArrowRight size={16} />
          </Link>
        </motion.div>

        {/* No Migration-Ready Warning */}
        <div style={{
          marginTop: '1.5rem', padding: '1rem 1.5rem', borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)',
          textAlign: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <AlertTriangle size={18} color="#ef4444" />
            <span style={{ color: '#ef4444', fontWeight: 600, fontSize: '0.95rem' }}>
              No Indian bank has achieved Migration-Ready status yet.
            </span>
          </div>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Industry average: <span style={{ color: '#f59e0b', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              {industryAverage.bankQms != null ? `${industryAverage.bankQms}/100` : '—'}
            </span>
            {totalScanned > 0 && <> · Based on real TLS scans of {totalScanned} banks</>}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', maxWidth: '900px', margin: '0 auto 4rem' }}>
        {[
          { Icon: ShieldAlert, color: '#ef4444', title: 'The Quantum Threat', desc: 'Quantum computers will break banking encryption by 2030-2034. Most Indian banks are not yet prepared for this transition.' },
          { Icon: BarChart3, color: 'var(--accent-cyan)', title: 'Migration Complexity Score', desc: 'We measure how difficult the migration will be for each bank — not just whether they are vulnerable. That is the gap no one else fills.' },
          { Icon: Zap, color: '#f59e0b', title: 'Harvest Now, Decrypt Later', desc: 'Your encrypted data can be captured today and decrypted later once quantum computers mature. This is an active and ongoing risk.' },
        ].map(card => (
          <div key={card.title} style={{ padding: '2rem 1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
              <div style={{ width: 48, height: 48, borderRadius: '12px', background: `${card.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <card.Icon size={24} color={card.color} />
              </div>
            </div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>{card.title}</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>{card.desc}</p>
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
        <Link to="/enterprise" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.875rem 2rem', background: 'var(--accent-cyan)', color: '#000', textDecoration: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '0.95rem' }}>
          Run Enterprise Scan <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
