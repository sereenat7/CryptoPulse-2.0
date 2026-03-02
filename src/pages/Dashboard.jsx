import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getTierFromQms, getTierDisplay, getTierColor } from '../tierConfig';
import { getBankLogoPath } from '../lib/bankLogos';
import {
  ArrowRight, Search, Clock, Shield, FileText,
  Network, AlertTriangle, Plus, TrendingUp, TrendingDown, Minus, RefreshCw
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function Dashboard() {
  const [scans, setScans] = useState([]);
  const [bankHistory, setBankHistory] = useState([]);
  const [rescanning, setRescanning] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      // Load local scan history
      try {
        const stored = JSON.parse(localStorage.getItem('cryptopulse_scans') || '[]');
        setScans(stored);
      } catch { /* ignore */ }

      // Fetch backend scan history for drift data
      try {
        const resp = await fetch(`${API_BASE}/api/scan-history`);
        if (resp.ok) {
          const data = await resp.json();
          setBankHistory(data.banks || []);
        }
      } catch { /* backend not running */ }
    };
    fetchData();
  }, []);

  const handleRescan = async (domain) => {
    setRescanning(domain);
    try {
      await fetch(`${API_BASE}/api/rescan/${encodeURIComponent(domain)}`, { method: 'POST' });
      // Refresh after a brief delay
      setTimeout(async () => {
        try {
          const resp = await fetch(`${API_BASE}/api/scan-history`);
          if (resp.ok) {
            const data = await resp.json();
            setBankHistory(data.banks || []);
          }
        } catch { /* backend not running */ }
        setRescanning(null);
      }, 5000);
    } catch {
      setRescanning(null);
    }
  };

  const DriftBadge = ({ value }) => {
    if (!value || value === 0) return <Minus size={14} color="var(--text-muted)" />;
    if (value > 0) return <span style={{ color: '#00ff94', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><TrendingUp size={13} />+{value}</span>;
    return <span style={{ color: '#ef4444', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><TrendingDown size={13} />{value}</span>;
  };

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1000px' }}>
      {/* Header */}
      <div className="cyber-hover" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', padding: '1.5rem', borderRadius: '12px', border: '2px solid rgba(0, 180, 255, 0.2)', transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
        <div>
          <h1 className="glow-hover" style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem', transition: 'all 0.3s ease' }}>
            CISO Dashboard
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Scan history, drift detection, and security intelligence
          </p>
        </div>
        <Link to="/enterprise" className="btn-primary pulse-hover cyber-btn" style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
          padding: '0.75rem 1.5rem', background: 'var(--accent-cyan)', color: '#000',
          textDecoration: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '0.9rem', border: '2px solid var(--accent-cyan)', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)'
        }}>
          <Plus size={16} /> New Scan
        </Link>
      </div>

      {/* Quick Stats */}
      <motion.div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '2rem' }}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        {[
          { label: 'Total Scans', value: Math.max(scans.length, bankHistory.length), icon: Search, color: 'var(--accent-cyan)' },
          { label: 'Domains Tracked', value: bankHistory.length || [...new Set(scans.map(s => s.domain))].length, icon: Shield, color: '#00ff94' },
          { label: 'Score Drops', value: bankHistory.filter(b => (b.drift?.bankQms || 0) < -5).length, icon: AlertTriangle, color: '#ef4444' },
          { label: 'Reports Generated', value: scans.filter(s => s.hasReport).length, icon: FileText, color: '#f59e0b' },
        ].map((stat, idx) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.1 }} className="card-hover cyber-hover pulse-hover" style={{ padding: '1.25rem', background: 'var(--bg-surface)', border: '2px solid var(--border-color)', borderRadius: '12px', textAlign: 'center', transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)', cursor: 'pointer' }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.6)';
              e.currentTarget.style.boxShadow = '0 0 30px rgba(0, 180, 255, 0.35), inset 0 0 15px rgba(0, 180, 255, 0.1)';
              e.currentTarget.style.transform = 'translateY(-6px) scale(1.02)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.transform = 'translateY(0) scale(1)';
            }}
          >
            <motion.div animate={{ y: [0, -2, 0] }} transition={{ repeat: Infinity, duration: 3 }}>
              <stat.icon size={24} color={stat.color} style={{ marginBottom: '0.75rem', opacity: 0.8, transition: 'all 0.3s ease' }} />
            </motion.div>
            <div style={{ fontSize: '2rem', fontWeight: 700, color: stat.color }}>{stat.value}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{stat.label}</div>
          </motion.div>
        ))}
      </motion.div>

      {/* ═══════ Bank Drift Monitoring ═══════ */}
      {bankHistory.length > 0 && (
        <div style={{ marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={18} color="var(--accent-cyan)" /> Drift Monitoring
          </h2>
          <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)' }}>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Bank</th>
                  <th style={thStyle}>QMS</th>
                  <th style={thStyle}>Ecosystem</th>
                  <th style={thStyle}>Drift</th>
                  <th style={thStyle}>Scans</th>
                  <th style={thStyle}>Last Scan</th>
                  <th style={{ ...thStyle, width: '90px' }}></th>
                </tr>
              </thead>
              <tbody>
                {bankHistory.map((bank, idx) => {
                  return (
                    <motion.tr key={bank.bankId} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.05 }} style={{ borderBottom: '1px solid var(--border-color)', transition: 'all 0.2s ease' }} className="cyber-row"
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'rgba(0, 180, 255, 0.08)';
                        e.currentTarget.style.borderLeft = '3px solid var(--accent-cyan)';
                        e.currentTarget.style.boxShadow = 'inset 0 0 10px rgba(0, 180, 255, 0.1), 0 0 12px rgba(0, 180, 255, 0.15)';
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.borderLeft = 'none';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    >
                      <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {getBankLogoPath(bank.name) && (
                          <img
                            src={getBankLogoPath(bank.name)}
                            alt={`${bank.name} logo`}
                            style={{ height: '24px', maxWidth: '70px', objectFit: 'contain', flexShrink: 0 }}
                            onError={(e) => e.target.style.display = 'none'}
                          />
                        )}
                        <div>
                          {bank.name}
                          <div style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{bank.domain}</div>
                        </div>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', color: getTierColor(bank.current?.bankQms), fontWeight: 700 }}>
                        {bank.current?.bankQms ?? '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', color: getTierColor(bank.current?.ecosystemQms), fontWeight: 700 }}>
                        {bank.current?.ecosystemQms ?? '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <DriftBadge value={bank.drift?.bankQms} />
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        {bank.scanCount}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {bank.current?.scanDate ? new Date(bank.current.scanDate).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <button onClick={() => handleRescan(bank.domain)} disabled={rescanning === bank.domain}
                          className="cyber-btn"
                          style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '4px 8px', cursor: rescanning === bank.domain ? 'default' : 'pointer', color: 'var(--accent-cyan)', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px', opacity: rescanning === bank.domain ? 0.5 : 1, transition: 'all 0.3s ease' }}>
                          <RefreshCw size={12} className={rescanning === bank.domain ? 'animate-spin' : ''} />
                          {rescanning === bank.domain ? '...' : 'Rescan'}
                        </button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scan History Table */}
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Clock size={18} color="var(--accent-cyan)" /> Your Enterprise Scans
        </h2>

        {scans.length > 0 ? (
          <div style={{ borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)' }}>
                  <th style={thStyle}>Scan ID</th>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Domain</th>
                  <th style={thStyle}>QMS</th>
                  <th style={thStyle}>Ecosystem</th>
                  <th style={thStyle}>Tier</th>
                  <th style={thStyle}>Date</th>
                  <th style={{ ...thStyle, width: '100px' }}></th>
                </tr>
              </thead>
              <tbody>
                {scans.slice().reverse().map((scan, idx) => {
                  const tier = scan.tier || getTierFromQms(scan.bankQms);
                  const td = getTierDisplay(tier);
                  return (
                    <motion.tr key={scan.scanId} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.05 }} style={{ borderBottom: '1px solid var(--border-color)', transition: 'all 0.2s ease' }} className="cyber-row"
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'rgba(0, 180, 255, 0.08)';
                        e.currentTarget.style.borderLeft = '3px solid var(--accent-cyan)';
                        e.currentTarget.style.boxShadow = 'inset 0 0 10px rgba(0, 180, 255, 0.1), 0 0 12px rgba(0, 180, 255, 0.15)';
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.borderLeft = 'none';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    >
                      <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{scan.scanId}</td>
                      <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-primary)' }}>{scan.domain}</td>
                      <td style={{ ...tdStyle, textAlign: 'center', color: getTierColor(scan.bankQms), fontWeight: 700 }}>{scan.bankQms ?? '—'}</td>
                      <td style={{ ...tdStyle, textAlign: 'center', color: getTierColor(scan.ecosystemQms), fontWeight: 700 }}>{scan.ecosystemQms ?? '—'}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '8px', fontSize: '0.7rem', fontWeight: 600, color: td.color, background: `${td.color}18` }}>
                          {td.label}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {scan.date ? new Date(scan.date).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <Link to={`/results/${scan.scanId}?domain=${encodeURIComponent(scan.domain)}`} style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          View <ArrowRight size={12} />
                        </Link>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{
            padding: '3rem', textAlign: 'center',
            background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px'
          }}>
            <Search size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem', opacity: 0.5 }} />
            <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', marginBottom: '0.5rem' }}>No enterprise scans yet</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Run your first enterprise scan to populate your dashboard with real security intelligence.
            </p>
            <Link to="/enterprise" style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.75rem 1.5rem', background: 'var(--accent-cyan)', color: '#000',
              textDecoration: 'none', borderRadius: '8px', fontWeight: 600
            }}>
              <Plus size={16} /> Run Enterprise Scan
            </Link>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <Link to="/settings" style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem',
          padding: '1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
          borderRadius: '12px', textDecoration: 'none', color: 'var(--text-primary)', transition: 'border-color 0.15s',
        }}>
          <Network size={24} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>Integrations</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Jira, Slack, Teams, SIEM</span>
        </Link>
        <Link to="/pricing" style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem',
          padding: '1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
          borderRadius: '12px', textDecoration: 'none', color: 'var(--text-primary)', transition: 'border-color 0.15s',
        }}>
          <Shield size={24} color="#f59e0b" />
          <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>Upgrade Plan</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Unlock continuous monitoring</span>
        </Link>
        <Link to="/methodology" style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem',
          padding: '1.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
          borderRadius: '12px', textDecoration: 'none', color: 'var(--text-primary)', transition: 'border-color 0.15s',
        }}>
          <FileText size={24} color="#00ff94" />
          <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>Methodology</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>How QMS works</span>
        </Link>
      </div>
    </div>
  );
}

const thStyle = {
  padding: '0.75rem 1rem',
  fontSize: '0.75rem',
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
