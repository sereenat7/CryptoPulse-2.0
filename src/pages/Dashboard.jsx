import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getTierFromQms, getTierDisplay, getTierColor } from '../tierConfig';
import {
  ArrowRight, Search, Clock, Shield, FileText,
  Network, Download, AlertTriangle, Plus
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

export default function Dashboard() {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load scan history from localStorage (in-memory until Supabase is configured)
    try {
      const stored = JSON.parse(localStorage.getItem('cryptopulse_scans') || '[]');
      setScans(stored);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '1000px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
            CISO Dashboard
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Your scan history and security intelligence
          </p>
        </div>
        <Link to="/enterprise" style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
          padding: '0.75rem 1.5rem', background: 'var(--accent-cyan)', color: '#000',
          textDecoration: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '0.9rem'
        }}>
          <Plus size={16} /> New Scan
        </Link>
      </div>

      {/* Quick Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        {[
          { label: 'Total Scans', value: scans.length, icon: Search, color: 'var(--accent-cyan)' },
          { label: 'Domains Scanned', value: [...new Set(scans.map(s => s.domain))].length, icon: Shield, color: '#00ff94' },
          { label: 'Critical Findings', value: scans.filter(s => s.tier === 'critical' || s.tier === 'at-risk').length, icon: AlertTriangle, color: '#ef4444' },
          { label: 'Reports Generated', value: scans.filter(s => s.hasReport).length, icon: FileText, color: '#f59e0b' },
        ].map(stat => (
          <div key={stat.label} style={{ padding: '1.25rem', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', textAlign: 'center' }}>
            <stat.icon size={24} color={stat.color} style={{ marginBottom: '0.75rem', opacity: 0.8 }} />
            <div style={{ fontSize: '2rem', fontWeight: 700, color: stat.color }}>{stat.value}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Scan History Table */}
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Clock size={18} color="var(--accent-cyan)" /> Recent Scans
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
                {scans.slice().reverse().map(scan => {
                  const tier = scan.tier || getTierFromQms(scan.bankQms);
                  const td = getTierDisplay(tier);
                  return (
                    <tr key={scan.scanId} style={{ borderBottom: '1px solid var(--border-color)' }}>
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
                    </tr>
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
            <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', marginBottom: '0.5rem' }}>No scans yet</h3>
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
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Jira, Slack, Teams</span>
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
