import { Link } from 'react-router-dom';
import { Shield, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function ResponsibleScanning() {
  return (
    <div className="container" style={{ padding: '3rem 24px 4rem', maxWidth: '800px' }}>
      <div className="cyber-hover" style={{ marginBottom: '3rem', paddingBottom: '1.5rem', borderBottom: '2px solid rgba(0, 180, 255, 0.2)', borderRadius: '0' }}>
        <h1 className="glow-hover" style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
          Responsible Scanning Policy
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.7 }}>
          CryptoPulse is built for defenders. Every scan we run uses publicly available data
          and standard TLS handshakes — the same mechanism your browser uses every time you visit a website.
        </p>
      </div>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Shield size={20} color="var(--accent-cyan)" /> Core Principles
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[
            'We only perform passive CT log searches and standard TLS handshakes',
            'We never attempt to exploit, brute-force, or penetrate any system',
            'Scanning is rate-limited to 3 concurrent connections per target',
            'We respect robots.txt and do not crawl web content',
            'All data is collected via the same mechanisms as a normal browser connection',
            'CT log data is already public by design (RFC 6962)',
          ].map((item, i) => (
            <div className="pulse-hover" key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.75rem 1rem', background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.15)', borderRadius: '8px', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
              <CheckCircle2 size={18} color="#00ff94" style={{ marginTop: 2, flexShrink: 0 }} />
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>
          Rate Limits
        </h2>
        <div className="card-hover" style={{ background: 'var(--bg-surface)', border: '2px solid rgba(0, 180, 255, 0.15)', borderRadius: '12px', overflow: 'hidden', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          {[
            ['Concurrent connections per target', '3'],
            ['Timeout per host', '10 seconds'],
            ['Retry on timeout', '2 attempts'],
            ['Delay between scans', '0.5 seconds'],
            ['Max scans per IP per hour', '3'],
          ].map(([label, value], i, arr) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderBottom: i < arr.length - 1 ? '1px solid var(--border-color)' : 'none' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{label}</span>
              <span style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>{value}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)' }}>
          What We Scan vs What We Don't
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="pulse-hover" style={{ padding: '1.25rem', background: 'rgba(0, 255, 148, 0.08)', border: '2px solid rgba(0, 255, 148, 0.3)', borderRadius: '12px', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <div style={{ fontWeight: 600, color: '#00ff94', marginBottom: '0.75rem' }}>What We Scan</div>
            {['TLS handshake data', 'Certificate chains', 'CT log entries', 'CNAME records', 'Public DNS', 'Cipher suites offered'].map(item => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                <span style={{ color: '#00ff94' }}>+</span> {item}
              </div>
            ))}
          </div>
          <div className="pulse-hover" style={{ padding: '1.25rem', background: 'rgba(239, 68, 68, 0.08)', border: '2px solid rgba(239, 68, 68, 0.3)', borderRadius: '12px', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: '0.75rem' }}>What We Don't</div>
            {['Port scanning', 'Vulnerability exploitation', 'Brute force attempts', 'Web content crawling', 'Internal network access', 'Authentication bypass'].map(item => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                <span style={{ color: '#ef4444' }}>×</span> {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cyber-hover" style={{ padding: '1.5rem', background: 'var(--bg-surface)', border: '2px solid rgba(255, 165, 0, 0.2)', borderRadius: '12px', display: 'flex', alignItems: 'flex-start', gap: '0.75rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
        <AlertTriangle size={20} color="#f59e0b" style={{ marginTop: 2, flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Concerned about a scan?</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            If you have concerns about CryptoPulse scanning your infrastructure, please contact us at{' '}
            <a href="mailto:research@cryptopulse.in" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>research@cryptopulse.in</a>.
            We take responsible disclosure seriously and will address any concerns promptly.
          </p>
        </div>
      </section>
    </div>
  );
}
