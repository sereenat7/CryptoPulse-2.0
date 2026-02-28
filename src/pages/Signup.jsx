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
    border: '1px solid var(--border-color)',
    borderRadius: 16,
    padding: '2.5rem',
  };

  const inputStyle = {
    width: '100%',
    padding: '0.75rem 1rem',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid var(--border-color)',
    borderRadius: 8,
    color: 'var(--text-primary)',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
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
  };

  const oauthBtn = {
    flex: 1,
    padding: '0.7rem',
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid var(--border-color)',
    borderRadius: 8,
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontSize: '0.9rem',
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
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={inputStyle} placeholder="you@example.com" />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('auth.password')}</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required style={inputStyle} placeholder="Min 6 characters" />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('auth.confirmPassword')}</label>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required style={inputStyle} placeholder="Re-enter password" />
        </div>
        <button type="submit" disabled={loading} style={btnStyle}>
          {loading ? '...' : t('auth.signupButton')}
        </button>
      </form>

      <div style={{ textAlign: 'center', margin: '1.5rem 0 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
        {t('auth.orContinue')}
      </div>

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button onClick={() => handleOAuth('google')} style={oauthBtn}>{t('auth.google')}</button>
        <button onClick={() => handleOAuth('github')} style={oauthBtn}>{t('auth.github')}</button>
      </div>

      <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
        {t('auth.hasAccount')}{' '}
        <Link to="/login" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>{t('nav.login')}</Link>
      </div>
    </div>
  );
}
