import { useState } from 'react';
import { Link } from 'react-router-dom';

// Complete bank data with trends
const BANKS = [
  { id: 'hdfc', name: 'HDFC Bank', domain: 'hdfc.com', qms: 74, ecosystemQms: 39, tier: 'moderate', trend: '+3', icon: '🏦' },
  { id: 'icici', name: 'ICICI Bank', domain: 'icicibank.com', qms: 68, ecosystemQms: 44, tier: 'moderate', trend: '+1', icon: '🏛️' },
  { id: 'axis', name: 'Axis Bank', domain: 'axisbank.com', qms: 61, ecosystemQms: 38, tier: 'challenging', trend: '0', icon: '🔷' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', domain: 'kotak.com', qms: 58, ecosystemQms: 35, tier: 'challenging', trend: '+5', icon: '🔴' },
  { id: 'yes', name: 'Yes Bank', domain: 'yesbank.in', qms: 53, ecosystemQms: 31, tier: 'challenging', trend: '0', icon: '💚' },
  { id: 'indusind', name: 'IndusInd Bank', domain: 'indusind.com', qms: 49, ecosystemQms: 29, tier: 'challenging', trend: '-2', icon: '🏦' },
  { id: 'federal', name: 'Federal Bank', domain: 'federalbank.co.in', qms: 46, ecosystemQms: 27, tier: 'challenging', trend: '0', icon: '🔵' },
  { id: 'sbi', name: 'State Bank of India', domain: 'sbi.co.in', qms: 42, ecosystemQms: 28, tier: 'at-risk', trend: '-2', icon: '🏢' },
  { id: 'pnb', name: 'Punjab National Bank', domain: 'pnb.co.in', qms: 38, ecosystemQms: 22, tier: 'at-risk', trend: '0', icon: '🏦' },
  { id: 'bob', name: 'Bank of Baroda', domain: 'bankofbaroda.in', qms: 35, ecosystemQms: 21, tier: 'at-risk', trend: '+2', icon: '🏛️' },
  { id: 'canara', name: 'Canara Bank', domain: 'canarabank.com', qms: 33, ecosystemQms: 19, tier: 'at-risk', trend: '0', icon: '🏦' },
  { id: 'iob', name: 'Indian Overseas Bank', domain: 'iob.in', qms: 31, ecosystemQms: 18, tier: 'at-risk', trend: '-1', icon: '🌊' },
  { id: 'union', name: 'Union Bank', domain: 'unionbank.com', qms: 28, ecosystemQms: 18, tier: 'critical', trend: '0', icon: '⚡' },
  { id: 'central', name: 'Central Bank of India', domain: 'centralbank.co.in', qms: 26, ecosystemQms: 17, tier: 'critical', trend: '-3', icon: '🏛️' },
  { id: 'idbi', name: 'IDBI Bank', domain: 'idbi.com', qms: 24, ecosystemQms: 16, tier: 'critical', trend: '0', icon: '🔶' },
  { id: 'uco', name: 'UCO Bank', domain: 'ucobank.com', qms: 22, ecosystemQms: 14, tier: 'critical', trend: '-1', icon: '🏦' },
  { id: 'boi', name: 'Bank of India', domain: 'bankofindia.co.in', qms: 21, ecosystemQms: 15, tier: 'critical', trend: '0', icon: '🇮🇳' },
  { id: 'psb', name: 'Punjab & Sind Bank', domain: 'psbindia.com', qms: 19, ecosystemQms: 12, tier: 'critical', trend: '0', icon: '🏦' },
  { id: 'indian', name: 'Indian Bank', domain: 'indianbank.in', qms: 18, ecosystemQms: 13, tier: 'critical', trend: '+1', icon: '🏛️' },
  { id: 'bom', name: 'Bank of Maharashtra', domain: 'bankofmaharashtra.in', qms: 16, ecosystemQms: 11, tier: 'critical', trend: '0', icon: '🏦' },
];

const TIER_CONFIG = {
  'migration-ready': { color: '#00ff94', label: '🟢 Migration-Ready', min: 80 },
  'moderate': { color: '#f59e0b', label: '🟡 Moderate', min: 60 },
  'challenging': { color: '#f97316', label: '🟠 Challenging', min: 40 },
  'at-risk': { color: '#ef4444', label: '🔴 At Risk', min: 20 },
  'critical': { color: '#dc2626', label: '⛔ Critical', min: 0 },
};

export default function Leaderboard() {
  const [sortBy, setSortBy] = useState('qms');
  const [filterTier, setFilterTier] = useState('all');

  // Calculate industry averages
  const avgBankQms = Math.round(BANKS.reduce((sum, b) => sum + b.qms, 0) / BANKS.length);
  const avgEcosystemQms = Math.round(BANKS.reduce((sum, b) => sum + b.ecosystemQms, 0) / BANKS.length);

  // Sort and filter banks
  let displayBanks = [...BANKS];
  if (filterTier !== 'all') {
    displayBanks = displayBanks.filter(b => b.tier === filterTier);
  }
  displayBanks.sort((a, b) => {
    if (sortBy === 'qms') return b.qms - a.qms;
    if (sortBy === 'ecosystem') return b.ecosystemQms - a.ecosystemQms;
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    return 0;
  });

  const handleShare = () => {
    const text = `India Banking Quantum Readiness Index\n\nIndustry Average: ${avgBankQms}/100\n\nNo Indian bank has achieved Migration-Ready status yet.\n\nSee the full leaderboard 👇\nhttps://cryptopulse.in/leaderboard`;
    if (navigator.share) {
      navigator.share({ text });
    } else {
      navigator.clipboard.writeText(text);
      alert('Copied to clipboard!');
    }
  };

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem' }}>
      
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
          India Banking Quantum Readiness Index
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Updated daily · {BANKS.length} banks tracked · <Link to="/methodology" style={{ color: 'var(--accent-cyan)' }}>Methodology</Link>
        </p>
      </div>

      {/* Summary Stats */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
        gap: '1rem',
        marginBottom: '2rem'
      }}>
        <div style={{
          padding: '1.25rem',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px'
        }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)' }}>
            INDUSTRY AVG BANK QMS
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#f59e0b' }}>
            {avgBankQms} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/ 100</span>
          </div>
          <div style={{ fontSize: '0.85rem', color: '#f59e0b' }}>🟠 Challenging</div>
        </div>

        <div style={{
          padding: '1.25rem',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px'
        }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)' }}>
            INDUSTRY AVG ECOSYSTEM QMS
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#ef4444' }}>
            {avgEcosystemQms} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/ 100</span>
          </div>
          <div style={{ fontSize: '0.85rem', color: '#ef4444' }}>🔴 At Risk</div>
        </div>

        <div style={{
          padding: '1.25rem',
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          borderRadius: '12px'
        }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)' }}>
            MIGRATION-READY BANKS
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#ef4444' }}>
            0 <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/ {BANKS.length}</span>
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>None achieved 80+ yet</div>
        </div>
      </div>

      {/* Warning Banner */}
      <div style={{
        padding: '1rem 1.5rem',
        background: 'rgba(239, 68, 68, 0.08)',
        border: '1px solid rgba(239, 68, 68, 0.25)',
        borderRadius: '8px',
        marginBottom: '2rem',
        textAlign: 'center',
        color: '#ef4444',
        fontWeight: 500
      }}>
        ⚠️ No Indian bank has achieved Migration-Ready status yet.
      </div>

      {/* Controls */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.5rem'
      }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <select 
            value={filterTier} 
            onChange={(e) => setFilterTier(e.target.value)}
            style={{
              padding: '0.5rem 1rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.85rem'
            }}
          >
            <option value="all">All Banks</option>
            <option value="moderate">🟡 Moderate</option>
            <option value="challenging">🟠 Challenging</option>
            <option value="at-risk">🔴 At Risk</option>
            <option value="critical">⛔ Critical</option>
          </select>

          <select 
            value={sortBy} 
            onChange={(e) => setSortBy(e.target.value)}
            style={{
              padding: '0.5rem 1rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.85rem'
            }}
          >
            <option value="qms">Sort by Bank QMS</option>
            <option value="ecosystem">Sort by Ecosystem QMS</option>
            <option value="name">Sort by Name</option>
          </select>
        </div>

        <button 
          onClick={handleShare}
          style={{
            padding: '0.5rem 1rem',
            background: 'transparent',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: '0.85rem'
          }}
        >
          📤 Share table
        </button>
      </div>

      {/* Leaderboard Table */}
      <div style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: '12px',
        overflow: 'hidden'
      }}>
        {/* Table Header */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '60px 1fr 100px 100px 120px 80px',
          padding: '1rem 1.5rem',
          background: 'rgba(0, 180, 255, 0.05)',
          borderBottom: '1px solid var(--border-color)',
          fontSize: '0.75rem',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em'
        }}>
          <span>Rank</span>
          <span>Bank</span>
          <span>QMS</span>
          <span>Ecosystem</span>
          <span>Tier</span>
          <span>Trend</span>
        </div>

        {/* Table Rows */}
        {displayBanks.map((bank, index) => {
          const tierConfig = TIER_CONFIG[bank.tier];
          const trendValue = parseInt(bank.trend);
          const trendIcon = trendValue > 0 ? '↑' : trendValue < 0 ? '↓' : '→';
          const trendColor = trendValue > 0 ? '#00ff94' : trendValue < 0 ? '#ef4444' : 'var(--text-muted)';
          
          return (
            <Link
              key={bank.id}
              to={`/check/${bank.id}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '60px 1fr 100px 100px 120px 80px',
                padding: '1rem 1.5rem',
                alignItems: 'center',
                borderBottom: '1px solid var(--border-color)',
                textDecoration: 'none',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <span style={{ 
                color: 'var(--text-muted)', 
                fontFamily: 'var(--font-mono)',
                fontSize: '0.9rem'
              }}>
                #{index + 1}
              </span>
              
              <span style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                {bank.icon} {bank.name}
              </span>
              
              <span style={{ 
                fontFamily: 'var(--font-mono)',
                fontWeight: 600,
                color: tierConfig.color
              }}>
                {bank.qms}
              </span>
              
              <span style={{ 
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-secondary)'
              }}>
                {bank.ecosystemQms}
              </span>
              
              <span style={{ 
                fontSize: '0.8rem',
                color: tierConfig.color
              }}>
                {tierConfig.label}
              </span>
              
              <span style={{ 
                fontFamily: 'var(--font-mono)',
                fontSize: '0.85rem',
                color: trendColor
              }}>
                {trendIcon}{bank.trend !== '0' ? bank.trend : ''}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Ecosystem QMS Note */}
      <div style={{
        marginTop: '1.5rem',
        padding: '1rem 1.5rem',
        background: 'rgba(245, 158, 11, 0.08)',
        border: '1px solid rgba(245, 158, 11, 0.2)',
        borderRadius: '8px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.75rem'
      }}>
        <span style={{ fontSize: '1.25rem' }}>⚠️</span>
        <div>
          <p style={{ color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 500, marginBottom: '0.25rem' }}>
            Ecosystem QMS is consistently lower than Bank QMS for every institution.
          </p>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            The weakest link is never the bank — it's the third-party vendors they depend on.
          </p>
          <Link to="/methodology" style={{ color: 'var(--accent-cyan)', fontSize: '0.85rem', marginTop: '0.5rem', display: 'inline-block' }}>
            What is Ecosystem QMS? →
          </Link>
        </div>
      </div>

      {/* CTA */}
      <div style={{ 
        marginTop: '3rem',
        textAlign: 'center',
        padding: '2rem',
        background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.08), rgba(0, 255, 148, 0.05))',
        border: '1px solid var(--border-color)',
        borderRadius: '16px'
      }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Want the full technical analysis?
        </h3>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
          Run a comprehensive scan with ecosystem mapping, CBOM generation, and migration roadmap.
        </p>
        <Link 
          to="/enterprise"
          style={{
            display: 'inline-block',
            padding: '0.875rem 2rem',
            background: 'var(--accent-cyan)',
            color: '#000',
            textDecoration: 'none',
            borderRadius: '8px',
            fontWeight: 600
          }}
        >
          For Banks →
        </Link>
      </div>
    </div>
  );
}
