import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { fetchTierConfig, getTierFromQms, getTierDisplay } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import { ChevronDown, Building2, ArrowRight, AlertTriangle, ShieldAlert, BarChart3, Zap } from 'lucide-react';
import { API_BASE } from '../config';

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
      <div className="cyber-hover" style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 4rem', paddingBottom: '2rem', borderBottom: '4px solid #000000', borderRadius: '0' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '2rem',
          padding: '6px 16px', background: '#00FF85', border: '3px solid #000000',
          borderRadius: '999px', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#111111',
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#111111' }}></span>
          {loading ? 'Connecting to scanner...' : `${totalScanned} banks scanned · ${banks.length} tracked · Live data from real TLS handshakes`}
        </div>

        <h1 className="glow-hover" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 900, marginBottom: '1.5rem', lineHeight: 1.2, color: 'var(--text-primary)', fontFamily: "'Anton', 'Bebas Neue', sans-serif", textTransform: 'uppercase' }}>
          Is your bank protecting your money from{' '}
          <span style={{ color: '#00FF85', fontFamily: "'Bebas Neue', 'Anton', sans-serif", fontStyle: 'italic', textShadow: '2px 2px 0px #000000' }}>tomorrow's threats?</span>
        </h1>

        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '560px', margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
          Quantum computers will break today's banking encryption by 2030–2034. 
          Your loan documents, your KYC data, your OTP — all at risk. 
          We scan real TLS handshakes and tell you exactly how prepared your bank is.
        </p>

        <div style={{ maxWidth: '480px', margin: '0 auto 1.5rem' }}>
          <div className="cyber-input" onClick={() => setIsDropdownOpen(!isDropdownOpen)} style={{
            padding: '1rem 1.5rem', background: '#FFFFFF', border: '3px solid #000000',
            borderRadius: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', fontSize: '1rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
            color: selectedBank ? '#111111' : '#666666', boxShadow: '3px 3px 0px #000000',
          }}>
            <span>{selectedBank ? banks.find(b => b.id === selectedBank)?.name : 'Select your bank'}</span>
            <ChevronDown size={18} style={{ color: 'var(--text-muted)', transition: 'transform 0.2s', transform: isDropdownOpen ? 'rotate(180deg)' : 'none' }} />
          </div>
          {isDropdownOpen && (
            <div style={{
              marginTop: '4px',
              background: '#FFFFFF', border: '3px solid #000000', borderRadius: '8px',
              maxHeight: '300px', overflowY: 'auto',
              boxShadow: '8px 8px 0px #000000'
            }}>
              {banks.map((bank, index) => {
                const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
                const tierCfg = getTierDisplay(tier);
                return (
                  <div key={bank.id} onClick={() => handleBankSelect(bank.id)} style={{
                    padding: '1rem 1.5rem', cursor: 'pointer', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center',
                    borderBottom: index < banks.length - 1 ? '1px solid #E0E0E0' : 'none',
                    transition: 'background 0.15s', background: '#FFFFFF',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#FFD400'}
                  onMouseLeave={e => e.currentTarget.style.background = '#FFFFFF'}
                  >
                    <span style={{ color: '#111111', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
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
              padding: '6px 14px', background: '#F5F1E8', border: '3px solid #000000',
              borderRadius: '999px', cursor: 'pointer', color: '#111111', fontSize: '0.85rem',
              boxShadow: '3px 3px 0px #000000',
            }}>
              {bank.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div style={{ width: '100%', maxWidth: '720px', margin: '0 auto 3rem' }}>
        <div style={{ width: '100%', height: '3px', background: '#000000' }}></div>
      </div>

      <div style={{ maxWidth: '720px', margin: '0 auto 4rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '1.5rem', color: 'var(--text-primary)', fontFamily: "'Anton', 'Bebas Neue', sans-serif", textTransform: 'uppercase' }}>
          How India's banks rank
        </h2>
        <motion.div style={{ background: '#F5F1E8', border: '4px solid #000000', borderRadius: '12px', overflow: 'hidden', boxShadow: '8px 8px 0px #000000' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, staggerChildren: 0.05 }}>
          {leaderboardBanks.length > 0 ? leaderboardBanks.map((bank, index) => {
            const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(bank.bankQms);
            const tierCfg = getTierDisplay(tier);
            return (
              <motion.div key={bank.id} onClick={() => handleBankSelect(bank.id)} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05 }} style={{
                padding: '1rem 1.5rem', display: 'grid', gridTemplateColumns: '40px 1fr auto auto',
                alignItems: 'center', gap: '1rem',
                borderBottom: index < leaderboardBanks.length - 1 ? '2px solid #000000' : 'none',
                cursor: 'pointer', transition: 'background 0.15s, border-left 0.3s',
                borderLeft: '4px solid transparent',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#FFD400'; e.currentTarget.style.borderLeft = '4px solid #000000'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderLeft = '4px solid transparent'; }}
              >
                <span style={{ color: '#111111', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>#{index + 1}</span>
                <span style={{ color: '#111111', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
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
                <div style={{ width: '100px', height: '10px', background: '#E0E0E0', border: '2px solid #000000', borderRadius: '0', overflow: 'hidden' }}>
                  <div style={{ width: `${bank.bankQms || 0}%`, height: '100%', background: tierCfg.color }}></div>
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
          <Link to="/leaderboard" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem', padding: '1rem 1.5rem', textAlign: 'center', color: '#111111', textDecoration: 'none', background: '#FFD400', fontSize: '0.9rem', fontWeight: 800, borderTop: '3px solid #000000', textTransform: 'uppercase' }}>
            See full leaderboard <ArrowRight size={16} />
          </Link>
        </motion.div>

        {/* No Migration-Ready Warning */}
        <div style={{
          marginTop: '1.5rem', padding: '1rem 1.5rem', borderRadius: '12px',
          background: '#FF4D4D', border: '4px solid #000000',
          boxShadow: '6px 6px 0px #000000', textAlign: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <AlertTriangle size={18} color="#111111" />
            <span style={{ color: '#111111', fontWeight: 800, fontSize: '0.95rem', textTransform: 'uppercase' }}>
              No Indian bank has achieved Migration-Ready status yet.
            </span>
          </div>
          <span style={{ color: '#111111', fontSize: '0.85rem' }}>
            Industry average: <span style={{ color: '#111111', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>
              {industryAverage.bankQms != null ? `${industryAverage.bankQms}/100` : '—'}
            </span>
            {totalScanned > 0 && <> · Based on real TLS scans of {totalScanned} banks</>}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', maxWidth: '900px', margin: '0 auto 4rem' }}>
        {[
          { Icon: ShieldAlert, color: '#FF4D4D', title: 'The Quantum Threat', desc: 'Quantum computers will break banking encryption by 2030-2034. Most Indian banks are not yet prepared for this transition.' },
          { Icon: BarChart3, color: '#00FF85', title: 'Migration Complexity Score', desc: 'We measure how difficult the migration will be for each bank — not just whether they are vulnerable. That is the gap no one else fills.' },
          { Icon: Zap, color: '#FFD400', title: 'Harvest Now, Decrypt Later', desc: 'Your encrypted data can be captured today and decrypted later once quantum computers mature. This is an active and ongoing risk.' },
        ].map(card => (
          <div key={card.title} style={{ padding: '2rem 1.5rem', background: '#F5F1E8', border: '4px solid #000000', borderRadius: '12px', textAlign: 'center', boxShadow: '8px 8px 0px #000000' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
              <div style={{ width: 48, height: 48, borderRadius: '8px', background: card.color, border: '3px solid #000000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <card.Icon size={24} color="#111111" />
              </div>
            </div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '0.75rem', color: '#111111', textTransform: 'uppercase' }}>{card.title}</h3>
            <p style={{ fontSize: '0.9rem', color: '#333333', lineHeight: 1.7 }}>{card.desc}</p>
          </div>
        ))}
      </div>

      <div style={{ textAlign: 'center', padding: '2.5rem', background: '#FFD400', border: '4px solid #000000', borderRadius: '12px', maxWidth: '600px', margin: '0 auto', boxShadow: '8px 8px 0px #000000' }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 900, marginBottom: '0.75rem', color: '#111111', textTransform: 'uppercase' }}>
          Work at a bank? Run a full security scan.
        </h3>
        <p style={{ color: '#333333', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
          Get your bank's complete quantum migration complexity score, ecosystem risk map, and CBOM — in 65 seconds.
        </p>
        <Link to="/enterprise" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.875rem 2rem', background: '#111111', color: '#FFFFFF', textDecoration: 'none', borderRadius: '8px', fontWeight: 800, fontSize: '0.95rem', border: '3px solid #000000', boxShadow: '4px 4px 0px #000000', textTransform: 'uppercase' }}>
          Run Enterprise Scan <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
