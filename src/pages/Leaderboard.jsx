import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { fetchTierConfig, getTierFromQms, getTierDisplay, getTierColor } from '../tierConfig';
import { AlertTriangle, Trophy, Share2, ArrowRight, HelpCircle, Info } from 'lucide-react';
import { getBankLogoPath } from '../lib/bankLogos';

const API_BASE = 'http://127.0.0.1:8000';

export default function Leaderboard() {
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState('qms');
  const [sortDir, setSortDir] = useState('desc');
  const [filterTier, setFilterTier] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchBanks = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/banks`);
        if (response.ok) {
          const data = await response.json();
          setBanks(data.banks || data || []);
        } else {
          setError('Failed to load bank data');
        }
      } catch {
        setError('Could not connect to backend. Make sure the server is running on port 8000.');
      } finally {
        setLoading(false);
      }
    };
    fetchBanks();
    fetchTierConfig();
  }, []);

  const scannedBanks = banks.filter(b => b.bankQms !== null && b.bankQms !== undefined);
  const avgBankQms = scannedBanks.length > 0 ? Math.round(scannedBanks.reduce((sum, b) => sum + b.bankQms, 0) / scannedBanks.length) : 0;
  const avgEcoQms = scannedBanks.length > 0 ? Math.round(scannedBanks.reduce((sum, b) => sum + (b.ecosystemQms ?? 0), 0) / scannedBanks.length) : 0;
  const migrationReadyCount = scannedBanks.filter(b => (b.bankQms ?? 0) >= 80).length;

  const sortedBanks = [...banks]
    .filter(b => {
      if (filterTier !== 'all') {
        const tier = b.tier && b.tier !== 'pending' ? b.tier : getTierFromQms(b.bankQms);
        if (tier !== filterTier) return false;
      }
      if (searchQuery) {
        return b.name.toLowerCase().includes(searchQuery.toLowerCase()) || b.domain?.toLowerCase().includes(searchQuery.toLowerCase());
      }
      return true;
    })
    .sort((a, b) => {
      const aQms = a.bankQms ?? -1;
      const bQms = b.bankQms ?? -1;
      if (sortBy === 'qms') return sortDir === 'desc' ? bQms - aQms : aQms - bQms;
      if (sortBy === 'ecosystem') {
        const aEco = a.ecosystemQms ?? -1;
        const bEco = b.ecosystemQms ?? -1;
        return sortDir === 'desc' ? bEco - aEco : aEco - bEco;
      }
      if (sortBy === 'name') return sortDir === 'desc' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
      return 0;
    });

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    } else {
      setSortBy(column);
      setSortDir('desc');
    }
  };

  const handleShare = () => {
    const top5 = [...scannedBanks].sort((a, b) => (b.bankQms ?? 0) - (a.bankQms ?? 0)).slice(0, 5);
    const text = `India Banking Quantum Readiness Index\n\nIndustry Average Bank QMS: ${avgBankQms}/100\nIndustry Average Ecosystem QMS: ${avgEcoQms}/100\n\n${top5.map((b, i) => `${i + 1}. ${b.name}: ${b.bankQms}/100`).join('\n')}\n\nNo Indian bank has achieved Migration-Ready status yet.\n\nCheck your bank: https://cryptopulse.in/leaderboard`;
    if (navigator.share) {
      navigator.share({ text });
    } else {
      navigator.clipboard.writeText(text);
      alert('Copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)' }}>Loading leaderboard...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <AlertTriangle size={22} color="#f59e0b" />
          <h2 style={{ color: 'var(--text-primary)', margin: 0 }}>Connection Error</h2>
        </div>
        <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1100px' }}>
      {/* Header */}
      <div className="cyber-hover" style={{ textAlign: 'center', marginBottom: '2rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <h1 className="glow-hover" style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
          India Banking Quantum Readiness Index
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
          Updated daily · {banks.length} banks tracked · <Link to="/methodology" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>Methodology</Link>
        </p>
      </div>

      {/* Industry Stats */}
      <motion.div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, staggerChildren: 0.1 }}
      >
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card-hover" style={{ background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Industry Average Bank QMS</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: getTierColor(avgBankQms) }}>{avgBankQms}<span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/100</span></div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card-hover" style={{ background: 'var(--bg-surface)', border: '2px solid rgba(0, 255, 148, 0.2)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Industry Average Ecosystem QMS</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: getTierColor(avgEcoQms) }}>{avgEcoQms}<span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/100</span></div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="pulse-hover" style={{ background: 'var(--bg-surface)', border: '2px solid rgba(255, 107, 107, 0.2)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Banks Tracked</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{banks.length}</div>
        </motion.div>
      </motion.div>

      {/* No Migration-Ready Warning */}
      {migrationReadyCount === 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem',
          padding: '1rem 1.5rem', marginBottom: '1.5rem', borderRadius: '8px', textAlign: 'center',
          background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)',
        }}>
          <AlertTriangle size={18} color="#ef4444" />
          <span style={{ color: '#ef4444', fontWeight: 600, fontSize: '0.95rem' }}>
            No Indian bank has achieved Migration-Ready status yet.
          </span>
        </div>
      )}

      {/* Ecosystem QMS Insight */}
      {scannedBanks.length > 0 && avgEcoQms < avgBankQms && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
          padding: '1rem 1.5rem', marginBottom: '1.5rem', borderRadius: '8px',
          background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.2)',
        }}>
          <Info size={18} color="#f59e0b" style={{ marginTop: 2, flexShrink: 0 }} />
          <div>
            <span style={{ color: '#f59e0b', fontWeight: 600, fontSize: '0.9rem' }}>
              Ecosystem QMS is consistently lower than Bank QMS for every institution.
            </span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', display: 'block', marginTop: '4px' }}>
              The weakest link is never the bank itself — it's the third-party vendors they depend on.{' '}
              <Link to="/methodology" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>What is Ecosystem QMS?</Link>
            </span>
          </div>
        </div>
      )}

      {/* Controls */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text" placeholder="Search bank..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
          className="cyber-input"
          style={{ flex: 1, minWidth: '200px', padding: '0.6rem 1rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '0.9rem' }}
        />
        <select value={filterTier} onChange={e => setFilterTier(e.target.value)}
          style={{ padding: '0.6rem 1rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
          <option value="all">All Tiers</option>
          <option value="migration-ready">Migration-Ready</option>
          <option value="moderate">Moderate</option>
          <option value="challenging">Challenging</option>
          <option value="at-risk">At Risk</option>
          <option value="critical">Critical</option>
          <option value="pending">Not Scanned</option>
        </select>
        <button onClick={handleShare} className="cyber-btn" style={{ padding: '0.6rem 1.25rem', background: 'rgba(0, 255, 148, 0.1)', border: '1px solid rgba(0, 255, 148, 0.3)', borderRadius: '8px', color: '#00ff94', cursor: 'pointer', fontWeight: 500, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', transition: 'all 0.3s ease' }}>
          <Share2 size={14} /> Share table
        </button>
      </div>

      {/* Table */}
      <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--bg-surface)' }}>
              <th style={{ ...thStyle, width: '50px' }}>Rank</th>
              <th style={{ ...thStyle, textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('name')}>
                Bank {sortBy === 'name' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('qms')}>
                QMS {sortBy === 'qms' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('ecosystem')}>
                Ecosystem {sortBy === 'ecosystem' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={thStyle}>Tier</th>
              <th style={thStyle}>Trend</th>
              <th style={{ ...thStyle, width: '60px' }}></th>
            </tr>
          </thead>
          <tbody>
            {sortedBanks.map((bank, i) => {
              const qms = bank.bankQms;
              const ecoQms = bank.ecosystemQms;
              const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(qms);
              const isScanned = qms !== null && qms !== undefined;
              const td = getTierDisplay(tier);
              const ecoTd = getTierDisplay(getTierFromQms(ecoQms));
              const trend = bank.trend || null;
              return (
                <motion.tr key={bank.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} style={{ borderBottom: '1px solid var(--border-color)', transition: 'all 0.2s ease' }} className="cyber-row"
                  onMouseEnter={e => {
                    e.currentTarget.style.background = 'rgba(0, 180, 255, 0.08)';
                    e.currentTarget.style.borderLeft = '3px solid var(--accent-cyan)';
                    e.currentTarget.style.boxShadow = 'inset 0 0 10px rgba(0, 180, 255, 0.1), 0 0 12px rgba(0, 180, 255, 0.15)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.borderLeft = 'none';
                    e.currentTarget.style.boxShadow = 'none';
                  }}>
                  <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {isScanned ? `#${i + 1}` : '—'}
                  </td>
                  <td style={tdStyle}>
                    <Link to={`/check/${bank.id}`} style={{ color: 'var(--text-primary)', textDecoration: 'none', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      {getBankLogoPath(bank.name) && (
                        <img
                          src={getBankLogoPath(bank.name)}
                          alt={`${bank.name} logo`}
                          style={{ height: '28px', maxWidth: '80px', objectFit: 'contain', flexShrink: 0 }}
                          onError={(e) => e.target.style.display = 'none'}
                        />
                      )}
                      <div>
                        {bank.name}
                        {bank.domain && <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}>{bank.domain}</div>}
                      </div>
                    </Link>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    {isScanned ? (
                      <span style={{ color: td.color, fontWeight: 700, fontSize: '1.1rem' }}>{qms}</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>—</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    {ecoQms != null ? (
                      <span style={{ color: ecoTd.color, fontWeight: 700, fontSize: '1.1rem' }}>{ecoQms}</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>—</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <span style={{
                      padding: '3px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600,
                      color: td.color, background: `${td.color}18`, border: `1px solid ${td.color}30`
                    }}>
                      {td.icon} {td.label}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
                    {trend ? (
                      <span style={{ color: trend > 0 ? '#00ff94' : trend < 0 ? '#ef4444' : 'var(--text-muted)' }}>
                        {trend > 0 ? `↑+${trend}` : trend < 0 ? `↓${trend}` : '→'}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>→</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <Link to={`/check/${bank.id}`} style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      View <ArrowRight size={12} />
                    </Link>
                  </td>
                </motion.tr>
              );
            })}
            {sortedBanks.length === 0 && (
              <tr>
                <td colSpan="7" style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  No banks match your filters
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
        Data from real-time TLS handshakes · CT log analysis · CNAME ecosystem mapping · Updated daily
      </div>
    </div>
  );
}

const thStyle = {
  padding: '0.75rem 1rem',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  textAlign: 'center',
  borderBottom: '1px solid var(--border-color)',
};

const tdStyle = {
  padding: '0.75rem 1rem',
  fontSize: '0.9rem',
};
