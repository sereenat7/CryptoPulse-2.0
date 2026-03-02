import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function Signup() {
  const { signUp, signInWithProvider, configured } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!configured) { setError('Supabase not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setError('');
    setLoading(true);
    try {
      await signUp(email, password);
      setSuccess('Account created! Check your email for a confirmation link.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider) => {
    if (!configured) { setError('Supabase not configured'); return; }
    try { await signInWithProvider(provider); } catch (err) { setError(err.message); }
  };

  const cardStyle = {
    maxWidth: 440,
    margin: '4rem auto',
    background: 'rgba(255,255,255,0.03)',
    border: '2px solid var(--border-color)',
    borderRadius: 16,
    padding: '2.5rem',
    transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
    position: 'relative',
  };

  const inputStyle = {
    width: '100%',
    padding: '0.75rem 1rem',
    background: 'rgba(255,255,255,0.05)',
    border: '2px solid var(--border-color)',
    borderRadius: 8,
    color: 'var(--text-primary)',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
  };

  const btnStyle = {
    width: '100%',
    padding: '0.85rem',
    background: 'linear-gradient(135deg, var(--accent-cyan), #00ff94)',
    border: 'none',
    borderRadius: 8,
    color: '#000',
    fontSize: '1rem',
    fontWeight: 700,
    cursor: 'pointer',
    opacity: loading ? 0.6 : 1,
    transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
    position: 'relative',
    overflow: 'hidden',
  };

  const oauthBtn = {
    flex: 1,
    padding: '0.7rem',
    background: 'rgba(255,255,255,0.06)',
    border: '2px solid var(--border-color)',
    borderRadius: 8,
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontSize: '0.9rem',
    transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
  };

  return (
    <div className="container" style={cardStyle}>
      <h1 style={{ textAlign: 'center', fontSize: '1.5rem', marginBottom: '0.5rem' }}>
        {t('auth.signupTitle')}
      </h1>

      {!configured && (
        <div style={{ background: 'rgba(250,204,21,0.1)', border: '1px solid rgba(250,204,21,0.3)', borderRadius: 8, padding: '0.8rem', margin: '1rem 0', fontSize: '0.85rem', color: '#facc15' }}>
          Warning: Supabase not configured. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> file.
        </div>
      )}

      {error && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '0.8rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#ef4444' }}>
          {error}
        </div>
      )}

      {success && (
        <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8, padding: '0.8rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#22c55e' }}>
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('auth.email')}</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="form-input" style={inputStyle} placeholder="you@example.com" 
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.95)';
              e.currentTarget.style.boxShadow = 'inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = 'var(--accent-cyan)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.98)';
              e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2), inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('auth.password')}</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="form-input" style={inputStyle} placeholder="Min 6 characters" 
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.95)';
              e.currentTarget.style.boxShadow = 'inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = 'var(--accent-cyan)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.98)';
              e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2), inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('auth.confirmPassword')}</label>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required className="form-input" style={inputStyle} placeholder="Re-enter password" 
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.95)';
              e.currentTarget.style.boxShadow = 'inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = 'var(--accent-cyan)';
              e.currentTarget.style.background = 'rgba(10, 14, 22, 0.98)';
              e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2), inset 0 0 8px rgba(0, 180, 255, 0.05)';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>
        <button type="submit" disabled={loading} className="cyber-btn pulse-hover" style={btnStyle}
          onMouseEnter={e => {
            if (!loading) {
              e.currentTarget.style.transform = 'translateY(-2px) scale(1.02)';
              e.currentTarget.style.boxShadow = '0 12px 24px rgba(0, 180, 255, 0.3), 0 0 20px rgba(0, 255, 148, 0.2)';
            }
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          {loading ? '...' : t('auth.signupButton')}
        </button>
      </form>

      <div style={{ textAlign: 'center', margin: '1.5rem 0 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
        {t('auth.orContinue')}
      </div>

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button onClick={() => handleOAuth('google')} style={oauthBtn} className="btn-secondary cyber-btn pulse-hover"
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.12)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.color = 'var(--accent-cyan)';
            e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.color = 'var(--text-secondary)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >{t('auth.google')}</button>
        <button onClick={() => handleOAuth('github')} style={oauthBtn} className="btn-secondary cyber-btn pulse-hover"
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.12)';
            e.currentTarget.style.borderColor = 'rgba(0, 180, 255, 0.3)';
            e.currentTarget.style.color = 'var(--accent-cyan)';
            e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 180, 255, 0.2)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
            e.currentTarget.style.borderColor = 'var(--border-color)';
            e.currentTarget.style.color = 'var(--text-secondary)';
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >{t('auth.github')}</button>
      </div>

      <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
        {t('auth.hasAccount')}{' '}
        <Link to="/login" className="btn-link" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', transition: 'all 0.3s ease' }}
          onMouseEnter={e => {
            e.currentTarget.style.textShadow = '0 0 10px rgba(0, 180, 255, 0.6)';
            e.currentTarget.style.color = '#00e0ff';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.textShadow = 'none';
            e.currentTarget.style.color = 'var(--accent-cyan)';
          }}
        >{t('nav.login')}</Link>
      </div>
    </div>
  );
}
