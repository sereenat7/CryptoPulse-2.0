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
          fontFamily: "'Anton', 'Bebas Neue', sans-serif",
          fontWeight: 900,
          textTransform: 'uppercase',
          marginBottom: '1rem',
          color: '#111111'
        }}>
          Simple pricing. Serious security.
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '500px', margin: '0 auto' }}>
          Start free. Scale when ready. No hidden fees.
        </p>
      </div>

      {/* Billing Toggle */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        gap: '0.5rem',
        marginBottom: '3rem',
        background: '#F5F1E8',
        padding: '4px',
        borderRadius: '8px',
        width: 'fit-content',
        margin: '0 auto 3rem',
        border: '3px solid #000000',
        boxShadow: '4px 4px 0px #000000',
      }}>
        <button
          onClick={() => setBillingPeriod('monthly')}
          style={{
            padding: '0.5rem 1.25rem',
            background: billingPeriod === 'monthly' ? '#FFD400' : 'transparent',
            border: billingPeriod === 'monthly' ? '2px solid #000000' : '2px solid transparent',
            borderRadius: '6px',
            color: '#111111',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 700,
          }}
        >
          Monthly
        </button>
        <button
          onClick={() => setBillingPeriod('annual')}
          style={{
            padding: '0.5rem 1.25rem',
            background: billingPeriod === 'annual' ? '#FFD400' : 'transparent',
            border: billingPeriod === 'annual' ? '2px solid #000000' : '2px solid transparent',
            borderRadius: '6px',
            color: '#111111',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 700,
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
            style={{
              padding: '2rem',
              background: plan.highlight ? '#FFD400' : '#F5F1E8',
              border: plan.highlight ? '5px solid #000000' : '4px solid #000000',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              boxShadow: plan.highlight ? '10px 10px 0px #000000' : '8px 8px 0px #000000',
            }}
          >
            {plan.highlight && (
              <div style={{
                position: 'absolute',
                top: '-14px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: '#8B5CF6',
                color: '#FFFFFF',
                padding: '4px 14px',
                borderRadius: '8px',
                fontSize: '0.7rem',
                fontWeight: 800,
                letterSpacing: '0.05em',
                border: '3px solid #000000',
                textTransform: 'uppercase',
              }}>
                ★ POPULAR
              </div>
            )}

            <h3 style={{ fontSize: '1.1rem', fontFamily: "'Anton', 'Bebas Neue', sans-serif", fontWeight: 900, textTransform: 'uppercase', marginBottom: '0.5rem', color: '#111111' }}>
              {plan.name}
            </h3>

            <div style={{ marginBottom: '1.5rem' }}>
              <span style={{ fontSize: '2.25rem', fontFamily: "'Anton', 'Bebas Neue', sans-serif", fontWeight: 900, color: '#111111' }}>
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
                  <span style={{ color: '#00FF85', fontWeight: 900 }}>✓</span>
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
              style={{
                display: 'block',
                textAlign: 'center',
                padding: '0.875rem 1.5rem',
                background: plan.highlight ? '#111111' : '#111111',
                border: '3px solid #000000',
                borderRadius: '8px',
                color: '#FFFFFF',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.9rem',
                boxShadow: '4px 4px 0px #000000',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = '#FFD400';
                e.currentTarget.style.color = '#111111';
                e.currentTarget.style.transform = 'translate(-2px, -2px)';
                e.currentTarget.style.boxShadow = '6px 6px 0px #000000';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = '#111111';
                e.currentTarget.style.color = '#FFFFFF';
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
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
          fontFamily: "'Anton', 'Bebas Neue', sans-serif",
          fontWeight: 900,
          textTransform: 'uppercase',
          marginBottom: '1.5rem',
          color: '#111111',
          textAlign: 'center'
        }}>
          Add-ons
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {ADD_ONS.map(addon => (
            <div
              key={addon.name}
              style={{
                padding: '1.25rem 1.5rem',
                background: '#F5F1E8',
                border: '4px solid #000000',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
                boxShadow: '6px 6px 0px #000000',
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
                color: '#111111',
                fontFamily: "'Anton', 'Bebas Neue', sans-serif",
                fontWeight: 900,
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
          fontFamily: "'Anton', 'Bebas Neue', sans-serif",
          fontWeight: 900,
          textTransform: 'uppercase',
          marginBottom: '1.5rem',
          color: '#111111',
          textAlign: 'center'
        }}>
          Feature comparison
        </h2>

        <div style={{
          background: '#F5F1E8',
          border: '4px solid #000000',
          borderRadius: '12px',
          overflow: 'hidden',
          boxShadow: '8px 8px 0px #000000'
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '3px solid #000000', background: '#FFD400' }}>
                <th style={{ padding: '1rem', textAlign: 'left', color: '#111111', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>Feature</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: '#111111', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>Free</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: '#111111', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>Premium</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: '#111111', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>Pro</th>
                <th style={{ padding: '1rem', textAlign: 'center', color: '#111111', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>Enterprise</th>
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
                <tr key={i} style={{ borderBottom: '2px solid #000000' }}>
                  <td style={{ padding: '0.875rem 1rem', color: '#111111', fontSize: '0.85rem', fontWeight: 600 }}>{feature}</td>
                  {values.map((val, j) => (
                    <td key={j} style={{
                      padding: '0.875rem 1rem',
                      textAlign: 'center',
                      color: val === '✓' ? '#00FF85' : '#666666',
                      fontSize: '0.9rem',
                      fontWeight: val === '✓' ? 900 : 400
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
        background: '#F5F1E8',
        border: '4px solid #000000',
        borderRadius: '12px',
        maxWidth: '600px',
        margin: '4rem auto 0',
        boxShadow: '8px 8px 0px #000000'
      }}>
        <h3 style={{ fontSize: '1.1rem', fontFamily: "'Anton', 'Bebas Neue', sans-serif", fontWeight: 900, textTransform: 'uppercase', marginBottom: '0.75rem', color: '#111111' }}>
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
            background: '#111111',
            color: '#FFFFFF',
            textDecoration: 'none',
            borderRadius: '8px',
            fontWeight: 700,
            border: '3px solid #000000',
            boxShadow: '4px 4px 0px #000000',
          }}
        >
          Contact Sales
        </a>
      </div>
    </div>
  );
}
