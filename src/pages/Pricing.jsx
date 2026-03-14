import { useState } from 'react';
import { Link } from 'react-router-dom';

const PLANS = [
  {
    id: 'citizen-free',
    name: 'Citizen Free',
    price: '₹0',
    period: 'forever',
    highlight: false,
    features: [
      'Check any bank\'s score',
      'Plain-language risk assessment',
      'Share and track progress',
      'Email alerts on score changes',
    ],
    limitations: [
      'No CBOM download',
      'No technical details',
      'No API access',
    ],
    cta: 'Get free',
    ctaLink: '/',
  },
  {
    id: 'citizen-premium',
    name: 'Citizen Premium',
    price: '₹99',
    period: '/month',
    highlight: false,
    features: [
      'Everything in Citizen Free',
      'Detailed risk explanations',
      'Multiple bank tracking',
      'Priority email alerts',
      'PDF reports',
    ],
    limitations: [
      'No CBOM download',
      'No API access',
    ],
    cta: 'Start trial',
    ctaLink: '/enterprise',
  },
  {
    id: 'professional',
    name: 'Professional',
    price: '₹59,999',
    period: '/month',
    highlight: true,
    features: [
      'Unlimited domain scans',
      'Full CBOM download (CycloneDX 1.5)',
      'Ecosystem risk graph',
      'Migration roadmap',
      'Threat actor attribution',
      'Confidentiality Horizon calculator',
      'PDF board reports',
      'Scan history & drift detection',
      '14-day scan retention',
    ],
    limitations: [
      'No continuous monitoring',
      'No Jira/Slack integration',
    ],
    cta: 'Start 14-day trial',
    ctaLink: '/enterprise',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '₹7,99,999',
    period: '/year',
    highlight: false,
    features: [
      'Everything in Professional',
      'Continuous monitoring (daily scans)',
      'Jira & Slack integration',
      'Microsoft Teams alerts',
      'API access (full programmatic)',
      'SIEM integration (Splunk/QRadar)',
      'Competitor bank comparison',
      'Board presentation mode',
      'Dedicated support',
      'Unlimited scan retention',
      'Custom compliance mapping',
    ],
    limitations: [],
    cta: 'Contact sales',
    ctaLink: 'mailto:enterprise@cryptopulse.in',
  },
  {
    id: 'consultant',
    name: 'Consultant',
    price: '₹4,99,999',
    period: '/year',
    highlight: false,
    features: [
      'Multi-client scanning (up to 25 domains)',
      'White-labelled PDF reports',
      'Compliance-ready CBOM for client deliverables',
      'Regulatory mapping (NIST, RBI, NQM)',
      'Ecosystem risk graph per client',
      'Bulk export (PDF + CBOM + JSON)',
      'Client management dashboard',
      'Priority scan queue',
    ],
    limitations: [],
    cta: 'Contact sales',
    ctaLink: 'mailto:consultants@cryptopulse.in',
  },
];

const ADD_ONS = [
  {
    name: 'Regulator Pack',
    price: 'Custom',
    desc: 'Industry-wide view, systemic risk mapping, RBI/NPCI/CERT-In compliance outputs',
  },
  {
    name: 'White Label',
    price: 'Custom',
    desc: 'Embed CryptoPulse in your own SOC dashboard, remove branding, PSU bank customisation',
  },
];

export default function Pricing() {
  const [billingPeriod, setBillingPeriod] = useState('annual');

  return (
    <div className="container" style={{ padding: '3rem 24px 4rem' }}>
      
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <h1 style={{ 
          fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', 
          fontWeight: 700, 
          marginBottom: '1rem',
          color: 'var(--text-primary)'
        }}>
          Simple pricing. Serious security.
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '500px', margin: '0 auto' }}>
          Start free. Scale when ready. No hidden fees.
        </p>
      </div>

      {/* Billing Toggle */}
      <div className="cyber-hover highlight-hover" style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        gap: '0.5rem',
        marginBottom: '3rem',
        background: 'var(--bg-surface)',
        padding: '4px',
        borderRadius: '8px',
        width: 'fit-content',
        margin: '0 auto 3rem',
        border: '2px solid rgba(0, 180, 255, 0.2)',
        transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}>
        <button
          onClick={() => setBillingPeriod('monthly')}
          className="btn-secondary cyber-btn"
          style={{
            padding: '0.5rem 1.25rem',
            background: billingPeriod === 'monthly' ? 'var(--accent-cyan)' : 'transparent',
            border: billingPeriod === 'monthly' ? '2px solid var(--accent-cyan)' : '2px solid transparent',
            borderRadius: '6px',
            color: billingPeriod === 'monthly' ? '#000' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          Monthly
        </button>
        <button
          onClick={() => setBillingPeriod('annual')}
          className="btn-secondary cyber-btn"
          style={{
            padding: '0.5rem 1.25rem',
            background: billingPeriod === 'annual' ? 'var(--accent-cyan)' : 'transparent',
            border: billingPeriod === 'annual' ? '2px solid var(--accent-cyan)' : '2px solid transparent',
            borderRadius: '6px',
            color: billingPeriod === 'annual' ? '#000' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          Annual — save 30%
        </button>
      </div>

      {/* Pricing Cards */}
      <div style={{ 
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '1.5rem',
        maxWidth: '1100px',
        margin: '0 auto 4rem'
      }}>
        {PLANS.map(plan => (
          <div
            key={plan.id}
            className="card-hover cyber-hover"
            style={{
              padding: '2rem',
              background: plan.highlight ? 'linear-gradient(135deg, rgba(0, 180, 255, 0.15), rgba(0, 255, 148, 0.08))' : 'var(--bg-surface)',
              border: plan.highlight ? '2px solid var(--accent-cyan)' : '2px solid var(--border-color)',
              borderRadius: '16px',
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {plan.highlight && (
              <div style={{
                position: 'absolute',
                top: '-12px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'var(--accent-cyan)',
                color: '#000',
                padding: '4px 12px',
                borderRadius: '12px',
                fontSize: '0.7rem',
                fontWeight: 600,
                letterSpacing: '0.05em'
              }}>
                ★ POPULAR
              </div>
            )}

            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
              {plan.name}
            </h3>

            <div style={{ marginBottom: '1.5rem' }}>
              <span style={{ fontSize: '2.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {plan.price}
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {plan.period}
              </span>
            </div>

            <div style={{ flex: 1, marginBottom: '1.5rem' }}>
              {plan.features.map((feature, i) => (
                <div key={i} style={{ 
                  display: 'flex', 
                  alignItems: 'flex-start', 
                  gap: '0.5rem',
                  marginBottom: '0.75rem',
                  fontSize: '0.85rem'
                }}>
                  <span style={{ color: '#00ff94' }}>✓</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{feature}</span>
                </div>
              ))}
              {plan.limitations.map((limitation, i) => (
                <div key={i} style={{ 
                  display: 'flex', 
                  alignItems: 'flex-start', 
                  gap: '0.5rem',
                  marginBottom: '0.75rem',
                  fontSize: '0.85rem'
                }}>
                  <span style={{ color: 'var(--text-muted)' }}>✗</span>
                  <span style={{ color: 'var(--text-muted)' }}>{limitation}</span>
                </div>
              ))}
            </div>

            <Link
              to={plan.ctaLink}
              className="btn-primary pulse-hover"
              style={{
                display: 'block',
                textAlign: 'center',
                padding: '0.875rem 1.5rem',
                background: plan.highlight ? 'var(--accent-cyan)' : 'rgba(0, 180, 255, 0.1)',
                border: plan.highlight ? '1px solid var(--accent-cyan)' : '1px solid rgba(0, 180, 255, 0.3)',
                borderRadius: '8px',
                color: plan.highlight ? '#000' : 'var(--accent-cyan)',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.9rem',
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                position: 'relative',
                overflow: 'hidden',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = plan.highlight ? 'rgba(0, 180, 255, 0.9)' : 'rgba(0, 180, 255, 0.2)';
                e.currentTarget.style.boxShadow = `0 0 20px rgba(0, 180, 255, 0.4), inset 0 0 10px rgba(0, 180, 255, 0.1)`;
                e.currentTarget.style.transform = 'translateY(-3px) scale(1.02)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = plan.highlight ? 'var(--accent-cyan)' : 'rgba(0, 180, 255, 0.1)';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              {plan.cta}
            </Link>
          </div>
        ))}
      </div>

      {/* Add-ons */}
      <div style={{ maxWidth: '700px', margin: '0 auto 4rem' }}>
        <h2 style={{ 
          fontSize: '1.25rem', 
          fontWeight: 600, 
          marginBottom: '1.5rem',
          color: 'var(--text-primary)',
          textAlign: 'center'
        }}>
          Add-ons
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {ADD_ONS.map(addon => (
            <div
              key={addon.name}
              className="highlight-hover cyber-row"
              style={{
                padding: '1.25rem 1.5rem',
                background: 'var(--bg-surface)',
                border: '2px solid var(--border-color)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                  {addon.name}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  {addon.desc}
                </div>
              </div>
              <div style={{ 
                color: 'var(--accent-cyan)', 
                fontFamily: 'var(--font-mono)',
                fontSize: '0.9rem'
              }}>
                {addon.price}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Comparison */}
      <div style={{ maxWidth: '900px', margin: '0 auto' }}>
        <h2 style={{ 
          fontSize: '1.25rem', 
          fontWeight: 600, 
          marginBottom: '1.5rem',
          color: 'var(--text-primary)',
          textAlign: 'center'
        }}>
          Feature comparison
        </h2>

        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          overflow: 'hidden'
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '1rem', textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.8rem' }}>Feature</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>Free</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>Premium</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: 'var(--accent-cyan)', fontSize: '0.8rem' }}>Pro</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>Enterprise</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Bank QMS lookup', '✓', '✓', '✓', '✓'],
                ['Domain scanning', '—', '—', '✓', '✓'],
                ['Ecosystem graph', '—', '—', '✓', '✓'],
                ['CBOM download', '—', '—', '✓', '✓'],
                ['Migration roadmap', '—', '—', '✓', '✓'],
                ['Threat attribution', '—', '—', '✓', '✓'],
                ['Continuous monitoring', '—', '—', '—', '✓'],
                ['Jira/Slack integration', '—', '—', '—', '✓'],
                ['API access', '—', '—', '—', '✓'],
                ['SIEM integration', '—', '—', '—', '✓'],
                ['Board presentation', '—', '—', '—', '✓'],
              ].map(([feature, ...values], i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.875rem 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{feature}</td>
                  {values.map((val, j) => (
                    <td key={j} style={{ 
                      padding: '0.875rem 1rem', 
                      textAlign: 'center',
                      color: val === '✓' ? '#00ff94' : 'var(--text-muted)',
                      fontSize: '0.9rem'
                    }}>
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* FAQ or Contact */}
      <div style={{ 
        marginTop: '4rem',
        textAlign: 'center',
        padding: '2rem',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        maxWidth: '600px',
        margin: '4rem auto 0'
      }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Questions?
        </h3>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          Talk to our team about custom requirements, volume pricing, or regulatory compliance.
        </p>
        <a 
          href="mailto:sales@cryptopulse.in"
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
          Contact Sales
        </a>
      </div>
    </div>
  );
}
