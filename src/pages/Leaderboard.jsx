import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000';

const TIER_COLORS = {
  'migration-ready': '#00ff94',
  'moderate': '#f59e0b',
  'challenging': '#f97316',
  'at-risk': '#ef4444',
  'critical': '#dc2626',
  'pending': '#6b7280',
  'unknown': '#6b7280',
};

const TIER_LABELS = {
  'migration-ready': 'Migration-Ready',
  'moderate': 'Moderate',
  'challenging': 'Challenging',
  'at-risk': 'At Risk',
  'critical': 'Critical',
  'pending': 'Not Scanned',
  'unknown': 'Unknown',
};

function getTierFromQms(qms) {
  if (qms === null || qms === undefined) return 'pending';
  if (qms >= 80) return 'migration-ready';
  if (qms >= 60) return 'moderate';
  if (qms >= 40) return 'challenging';
  if (qms >= 20) return 'at-risk';
  return 'critical';
}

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
          setBanks(data);
        } else {
          setError('Failed to load bank data');
        }
      } catch (err) {
        setError('Could not connect to backend. Make sure the server is running on port 8000.');
      } finally {
        setLoading(false);
      }
    };
    fetchBanks();
  }, []);

  const scannedBanks = banks.filter(b => b.bankQms !== null && b.bankQms !== undefined);
  const avgQms = scannedBanks.length > 0 ? Math.round(scannedBanks.reduce((sum, b) => sum + b.bankQms, 0) / scannedBanks.length) : 0;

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
      if (sortBy === 'name') return sortDir === 'desc' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
      if (sortBy === 'tls') {
        const aTls = a.tlsVersion || '';
        const bTls = b.tlsVersion || '';
        return sortDir === 'desc' ? bTls.localeCompare(aTls) : aTls.localeCompare(bTls);
      }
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
    const top5 = scannedBanks.sort((a, b) => (b.bankQms ?? 0) - (a.bankQms ?? 0)).slice(0, 5);
    const text = `🏦 India's Bank Quantum Security Leaderboard\n\nIndustry Average: ${avgQms}/100\n\n${top5.map((b, i) => `${i + 1}. ${b.name}: ${b.bankQms}/100`).join('\n')}\n\nCheck your bank's score → https://cryptopulse.in/leaderboard`;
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
        <div style={{ color: 'var(--text-secondary)' }}>Loading leaderboard from backend...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ padding: '4rem 24px', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem' }}>⚠️ Connection Error</h2>
        <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1100px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
          🏆 Quantum Security Leaderboard
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem' }}>
          Real-time cryptographic health of India's banks — data from live TLS scans
        </p>
      </div>

      {/* Stats Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '2rem' }}>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{banks.length}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Banks</div>
        </div>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#00ff94' }}>{scannedBanks.length}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Scanned</div>
        </div>
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: avgQms >= 60 ? '#00ff94' : '#f59e0b' }}>{avgQms}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Avg QMS</div>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text" placeholder="Search bank..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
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
        <button onClick={handleShare} style={{ padding: '0.6rem 1.25rem', background: 'rgba(0, 255, 148, 0.1)', border: '1px solid rgba(0, 255, 148, 0.3)', borderRadius: '8px', color: '#00ff94', cursor: 'pointer', fontWeight: 500, fontSize: '0.85rem' }}>
          📤 Share
        </button>
      </div>

      {/* Table */}
      <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--bg-surface)' }}>
              <th style={{ ...thStyle, width: '50px' }}>#</th>
              <th style={{ ...thStyle, textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('name')}>
                Bank {sortBy === 'name' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('qms')}>
                QMS {sortBy === 'qms' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('tls')}>
                TLS {sortBy === 'tls' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={thStyle}>Tier</th>
              <th style={thStyle}>Key</th>
              <th style={{ ...thStyle, width: '60px' }}></th>
            </tr>
          </thead>
          <tbody>
            {sortedBanks.map((bank, i) => {
              const qms = bank.bankQms;
              const tier = bank.tier && bank.tier !== 'pending' ? bank.tier : getTierFromQms(qms);
              const isScanned = qms !== null && qms !== undefined;
              return (
                <tr key={bank.id} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(0, 180, 255, 0.04)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {isScanned ? i + 1 : '—'}
                  </td>
                  <td style={tdStyle}>
                    <Link to={`/check/${bank.id}`} style={{ color: 'var(--text-primary)', textDecoration: 'none', fontWeight: 500 }}>
                      {bank.name}
                    </Link>
                    {bank.domain && <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}>{bank.domain}</div>}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    {isScanned ? (
                      <span style={{ color: TIER_COLORS[tier], fontWeight: 700, fontSize: '1.1rem' }}>{qms}</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>—</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {bank.tlsVersion || '—'}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <span style={{
                      padding: '3px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600,
                      color: TIER_COLORS[tier], background: `${TIER_COLORS[tier]}18`, border: `1px solid ${TIER_COLORS[tier]}30`
                    }}>
                      {TIER_LABELS[tier]}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {bank.keyInfo ? `${bank.keyInfo.algorithm}-${bank.keyInfo.size}` : '—'}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <Link to={`/check/${bank.id}`} style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.8rem' }}>
                      View →
                    </Link>
                  </td>
                </tr>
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
        Data from real-time TLS handshakes · CT log analysis · DNS resolution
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
