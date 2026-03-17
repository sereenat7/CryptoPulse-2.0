import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function Signup() {
  const { signUp, signInWithProvider, configured } = useAuth();
  const { t } = useLanguage();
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
    background: '#F5F1E8',
    border: '4px solid #000000',
    borderRadius: 12,
    padding: '2.5rem',
    boxShadow: '8px 8px 0px #000000',
    color: '#111111',
    position: 'relative',
  };

  const inputStyle = {
    width: '100%',
    padding: '0.75rem 1rem',
    background: '#FFFFFF',
    border: '3px solid #000000',
    borderRadius: 8,
    color: '#111111',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    boxShadow: '3px 3px 0px #000000',
  };

  const btnStyle = {
    width: '100%',
    padding: '0.85rem',
    background: '#FFD400',
    border: '3px solid #000000',
    borderRadius: 8,
    color: '#111111',
    fontSize: '1rem',
    fontWeight: 800,
    textTransform: 'uppercase',
    cursor: 'pointer',
    opacity: loading ? 0.6 : 1,
    boxShadow: '4px 4px 0px #000000',
    position: 'relative',
    overflow: 'hidden',
  };

  const oauthBtn = {
    flex: 1,
    padding: '0.7rem',
    background: '#FFFFFF',
    border: '3px solid #000000',
    borderRadius: 8,
    color: '#111111',
    cursor: 'pointer',
    fontSize: '0.9rem',
    boxShadow: '3px 3px 0px #000000',
    fontWeight: 700,
  };

  return (
    <div className="container" style={cardStyle}>
      <h1 style={{ textAlign: 'center', fontSize: '1.5rem', marginBottom: '0.5rem', fontFamily: "'Anton', 'Bebas Neue', sans-serif", fontWeight: 900, textTransform: 'uppercase', color: '#111111' }}>
        {t('auth.signupTitle')}
      </h1>

      {!configured && (
        <div style={{ background: '#FFD400', border: '3px solid #000000', borderRadius: 8, padding: '0.8rem', margin: '1rem 0', fontSize: '0.85rem', color: '#111111', boxShadow: '3px 3px 0px #000000', fontWeight: 700 }}>
          Warning: Supabase not configured. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> file.
        </div>
      )}

      {error && (
        <div style={{ background: '#FF4D4D', border: '3px solid #000000', borderRadius: 8, padding: '0.8rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#111111', boxShadow: '3px 3px 0px #000000', fontWeight: 700 }}>
          {error}
        </div>
      )}

      {success && (
        <div style={{ background: '#00FF85', border: '3px solid #000000', borderRadius: 8, padding: '0.8rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#111111', boxShadow: '3px 3px 0px #000000', fontWeight: 700 }}>
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: '#111111', fontWeight: 700, textTransform: 'uppercase' }}>{t('auth.email')}</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="form-input" style={inputStyle} placeholder="you@example.com"
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = '#00C2FF';
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = '#000000';
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: '#111111', fontWeight: 700, textTransform: 'uppercase' }}>{t('auth.password')}</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="form-input" style={inputStyle} placeholder="Min 6 characters"
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = '#00C2FF';
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = '#000000';
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: '#111111', fontWeight: 700, textTransform: 'uppercase' }}>{t('auth.confirmPassword')}</label>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required className="form-input" style={inputStyle} placeholder="Re-enter password"
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
            onFocus={e => {
              e.currentTarget.style.borderColor = '#00C2FF';
              e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
            }}
            onBlur={e => {
              e.currentTarget.style.borderColor = '#000000';
              e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
            }}
          />
        </div>
        <button type="submit" disabled={loading} className="cyber-btn pulse-hover" style={btnStyle}
          onMouseEnter={e => {
            if (!loading) {
              e.currentTarget.style.transform = 'translate(-2px, -2px)';
              e.currentTarget.style.boxShadow = '6px 6px 0px #000000';
            }
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '4px 4px 0px #000000';
          }}
        >
          {loading ? '...' : t('auth.signupButton')}
        </button>
      </form>

      <div style={{ textAlign: 'center', margin: '1.5rem 0 1rem', color: '#111111', fontSize: '0.85rem', fontWeight: 700 }}>
        {t('auth.orContinue')}
      </div>

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button onClick={() => handleOAuth('google')} style={oauthBtn} className="btn-secondary cyber-btn pulse-hover"
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(-2px, -2px)';
            e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
          }}
        >{t('auth.google')}</button>
        <button onClick={() => handleOAuth('github')} style={oauthBtn} className="btn-secondary cyber-btn pulse-hover"
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translate(-2px, -2px)';
            e.currentTarget.style.boxShadow = '5px 5px 0px #000000';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '3px 3px 0px #000000';
          }}
        >{t('auth.github')}</button>
      </div>

      <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: '#111111' }}>
        {t('auth.hasAccount')}{' '}
        <Link to="/login" className="btn-link" style={{ color: '#00FF85', fontWeight: 700, textDecoration: 'underline' }}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#00C2FF';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = '#00FF85';
          }}
        >{t('nav.login')}</Link>
      </div>
    </div>
  );
}
