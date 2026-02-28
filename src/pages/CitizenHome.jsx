import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

// Bank data - real Indian banks with mock QMS scores
const BANKS = [
  { id: 'hdfc', name: 'HDFC Bank', domain: 'hdfc.com', qms: 74, ecosystemQms: 39, tier: 'moderate', icon: '🏦' },
  { id: 'icici', name: 'ICICI Bank', domain: 'icicibank.com', qms: 68, ecosystemQms: 44, tier: 'moderate', icon: '🏛️' },
  { id: 'axis', name: 'Axis Bank', domain: 'axisbank.com', qms: 61, ecosystemQms: 38, tier: 'challenging', icon: '🔷' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', domain: 'kotak.com', qms: 58, ecosystemQms: 35, tier: 'challenging', icon: '🔴' },
  { id: 'sbi', name: 'State Bank of India', domain: 'sbi.co.in', qms: 42, ecosystemQms: 28, tier: 'at-risk', icon: '🏢' },
  { id: 'pnb', name: 'Punjab National Bank', domain: 'pnb.co.in', qms: 38, ecosystemQms: 22, tier: 'at-risk', icon: '🏦' },
  { id: 'bob', name: 'Bank of Baroda', domain: 'bankofbaroda.in', qms: 35, ecosystemQms: 21, tier: 'at-risk', icon: '🏛️' },
  { id: 'canara', name: 'Canara Bank', domain: 'canarabank.com', qms: 33, ecosystemQms: 19, tier: 'at-risk', icon: '🏦' },
  { id: 'union', name: 'Union Bank', domain: 'unionbank.com', qms: 28, ecosystemQms: 18, tier: 'critical', icon: '⚡' },
  { id: 'idbi', name: 'IDBI Bank', domain: 'idbi.com', qms: 24, ecosystemQms: 16, tier: 'critical', icon: '🔶' },
];

const TIER_CONFIG = {
  'moderate': { color: '#f59e0b', label: '🟡 Moderate', bg: 'rgba(245, 158, 11, 0.1)' },
  'challenging': { color: '#f97316', label: '🟠 Challenging', bg: 'rgba(249, 115, 22, 0.1)' },
  'at-risk': { color: '#ef4444', label: '🔴 At Risk', bg: 'rgba(239, 68, 68, 0.1)' },
  'critical': { color: '#dc2626', label: '⛔ Critical', bg: 'rgba(220, 38, 38, 0.1)' },
};

export default function CitizenHome() {
  const [selectedBank, setSelectedBank] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const navigate = useNavigate();

  const handleBankSelect = (bankId) => {
    setSelectedBank(bankId);
    setIsDropdownOpen(false);
    navigate(`/check/${bankId}`);
  };

  const popularBanks = BANKS.slice(0, 5);
  const leaderboardBanks = BANKS.sort((a, b) => b.qms - a.qms).slice(0, 5);

  return (
    <div className="container" style={{ padding: '3rem 24px', minHeight: 'calc(100vh - 160px)' }}>
      
      {/* ABOVE THE FOLD - Hero Section */}
      <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 4rem' }}>
        
        {/* Live Status Pill */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '2rem',
          padding: '6px 16px',
          background: 'rgba(0, 255, 148, 0.08)',
          border: '1px solid rgba(0, 255, 148, 0.25)',
          borderRadius: '20px',
          fontSize: '0.75rem',
          fontFamily: 'var(--font-mono)',
          color: '#00ff94',
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00ff94', boxShadow: '0 0 8px #00ff94' }}></span>
          Last updated: Today, Feb 28 2026 · 20 banks tracked
        </div>

        {/* Main Headline - Question format */}
        <h1 style={{ 
          fontSize: 'clamp(2rem, 5vw, 3rem)', 
          fontWeight: 700, 
          marginBottom: '1.5rem', 
          lineHeight: 1.2,
          color: 'var(--text-primary)'
        }}>
          Is your bank protecting your money from{' '}
          <span style={{ color: 'var(--accent-cyan)' }}>tomorrow's threats?</span>
        </h1>

        {/* Subheadline - Plain language */}
        <p style={{ 
          fontSize: '1.1rem', 
          color: 'var(--text-secondary)', 
          maxWidth: '560px', 
          margin: '0 auto 2.5rem',
          lineHeight: 1.7
        }}>
          Quantum computers will break today's banking encryption by 2030–2034. 
          Your loan documents, your KYC data, your OTP — all at risk. 
          We tell you exactly how prepared your bank is.
        </p>

        {/* Bank Selector Dropdown */}
        <div style={{ position: 'relative', maxWidth: '480px', margin: '0 auto 1.5rem' }}>
          <div 
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            style={{
              padding: '1rem 1.5rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '1rem',
              color: selectedBank ? 'var(--text-primary)' : 'var(--text-secondary)',
              transition: 'border-color 0.2s',
            }}
          >
            <span>{selectedBank ? BANKS.find(b => b.id === selectedBank)?.name : 'Select your bank'}</span>
            <span style={{ fontSize: '0.8rem' }}>▼</span>
          </div>
          
          {isDropdownOpen && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: '4px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              maxHeight: '300px',
              overflowY: 'auto',
              zIndex: 100,
            }}>
              {BANKS.map(bank => (
                <div
                  key={bank.id}
                  onClick={() => handleBankSelect(bank.id)}
                  style={{
                    padding: '0.875rem 1.5rem',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid var(--border-color)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.target.style.background = 'var(--bg-surface-hover)'}
                  onMouseLeave={e => e.target.style.background = 'transparent'}
                >
                  <span style={{ color: 'var(--text-primary)' }}>{bank.icon} {bank.name}</span>
                  <span style={{ 
                    fontSize: '0.75rem', 
                    padding: '2px 8px',
                    borderRadius: '4px',
                    background: TIER_CONFIG[bank.tier].bg,
                    color: TIER_CONFIG[bank.tier].color 
                  }}>
                    {bank.qms}/100
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Select Chips */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginRight: '0.5rem' }}>Popular:</span>
          {popularBanks.map(bank => (
            <button
              key={bank.id}
              onClick={() => handleBankSelect(bank.id)}
              style={{
                padding: '6px 14px',
                background: 'rgba(0, 180, 255, 0.08)',
                border: '1px solid rgba(0, 180, 255, 0.2)',
                borderRadius: '16px',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
                fontSize: '0.85rem',
                transition: 'all 0.2s',
              }}
              onMouseEnter={e => {
                e.target.style.background = 'rgba(0, 180, 255, 0.15)';
                e.target.style.color = 'var(--accent-cyan)';
              }}
              onMouseLeave={e => {
                e.target.style.background = 'rgba(0, 180, 255, 0.08)';
                e.target.style.color = 'var(--text-secondary)';
              }}
            >
              {bank.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Divider */}
      <div style={{ 
        width: '100%', 
        maxWidth: '720px', 
        margin: '0 auto 3rem',
        borderBottom: '1px solid var(--border-color)',
        position: 'relative'
      }}>
        <div style={{
          position: 'absolute',
          top: '-1px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '100px',
          height: '1px',
          background: 'linear-gradient(90deg, transparent, var(--accent-cyan), transparent)'
        }}></div>
      </div>

      {/* BELOW THE FOLD - Leaderboard Teaser */}
      <div style={{ maxWidth: '720px', margin: '0 auto 4rem' }}>
        <h2 style={{ 
          fontSize: '1.5rem', 
          fontWeight: 600, 
          marginBottom: '1.5rem',
          color: 'var(--text-primary)'
        }}>
          How India's banks rank
        </h2>

        <div style={{ 
          background: 'var(--bg-surface)', 
          border: '1px solid var(--border-color)', 
          borderRadius: '12px',
          overflow: 'hidden'
        }}>
          {leaderboardBanks.map((bank, index) => (
            <div
              key={bank.id}
              onClick={() => handleBankSelect(bank.id)}
              style={{
                padding: '1rem 1.5rem',
                display: 'grid',
                gridTemplateColumns: '40px 1fr auto auto',
                alignItems: 'center',
                gap: '1rem',
                borderBottom: index < leaderboardBanks.length - 1 ? '1px solid var(--border-color)' : 'none',
                cursor: 'pointer',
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
              <div style={{ 
                width: '100px', 
                height: '8px', 
                background: 'var(--bg-main)', 
                borderRadius: '4px',
                overflow: 'hidden'
              }}>
                <div style={{ 
                  width: `${bank.qms}%`, 
                  height: '100%', 
                  background: TIER_CONFIG[bank.tier].color,
                  borderRadius: '4px'
                }}></div>
              </div>
              <span style={{ 
                fontSize: '0.8rem',
                fontFamily: 'var(--font-mono)',
                color: TIER_CONFIG[bank.tier].color,
                minWidth: '100px',
                textAlign: 'right'
              }}>
                {bank.qms} {TIER_CONFIG[bank.tier].label}
              </span>
            </div>
          ))}
          
          {/* See Full Leaderboard Link */}
          <Link 
            to="/leaderboard"
            style={{
              display: 'block',
              padding: '1rem 1.5rem',
              textAlign: 'center',
              color: 'var(--accent-cyan)',
              textDecoration: 'none',
              background: 'rgba(0, 180, 255, 0.05)',
              fontSize: '0.9rem',
              transition: 'background 0.15s',
            }}
          >
            See full leaderboard →
          </Link>
        </div>

        {/* Industry Warning */}
        <div style={{
          marginTop: '1.5rem',
          padding: '1rem 1.5rem',
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem'
        }}>
          <span style={{ fontSize: '1.25rem' }}>⚠️</span>
          <div>
            <span style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>Industry average: </span>
            <span style={{ color: '#f59e0b', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>47/100</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', display: 'block', marginTop: '4px' }}>
              No Indian bank has achieved Migration-Ready status yet.
            </span>
          </div>
        </div>
      </div>

      {/* THREE EXPLAINER CARDS */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', 
        gap: '1.5rem',
        maxWidth: '900px',
        margin: '0 auto 4rem'
      }}>
        {[
          {
            icon: '🔒',
            title: 'The threat',
            desc: 'Quantum computers will break banking encryption by 2030–2034. India\'s banks are not ready.'
          },
          {
            icon: '📊',
            title: 'The score',
            desc: 'We measure how hard migration will be — not just if you\'re vulnerable. That\'s the gap no one else fills.'
          },
          {
            icon: '⚡',
            title: 'The risk',
            desc: 'Your data is being collected right now. Quantum computers will read it later. This is called Harvest Now, Decrypt Later.'
          }
        ].map(card => (
          <div
            key={card.title}
            style={{
              padding: '1.5rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>{card.icon}</div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
              {card.title}
            </h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {card.desc}
            </p>
          </div>
        ))}
      </div>

      {/* CTA for Banks */}
      <div style={{ 
        textAlign: 'center', 
        padding: '2.5rem',
        background: 'linear-gradient(135deg, rgba(0, 180, 255, 0.08), rgba(0, 255, 148, 0.05))',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        maxWidth: '600px',
        margin: '0 auto'
      }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Work at a bank? Run a full security scan.
        </h3>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
          Get your bank's complete quantum migration complexity score, ecosystem risk map, and CBOM — in 65 seconds.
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
            fontWeight: 600,
            fontSize: '0.95rem',
            transition: 'transform 0.15s, box-shadow 0.15s',
          }}
        >
          For Banks →
        </Link>
      </div>
    </div>
  );
}
