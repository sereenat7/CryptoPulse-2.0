import { useLanguage } from '../i18n/LanguageContext';

export default function LanguageToggle() {
  const { lang, toggle } = useLanguage();

  return (
    <button
      onClick={toggle}
      style={{
        background: 'rgba(139,92,246,0.35)',
        border: '2px solid rgba(139,92,246,0.6)',
        borderRadius: 8,
        padding: '6px 14px',
        color: '#FFFFFF',
        cursor: 'pointer',
        fontSize: '0.85rem',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        transition: 'all 0.2s',
      }}
      onMouseEnter={e => { e.target.style.background = 'rgba(139,92,246,0.5)'; }}
      onMouseLeave={e => { e.target.style.background = 'rgba(139,92,246,0.35)'; }}
      title={lang === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
    >
      <span style={{ fontSize: '1rem' }}>🌐</span>
      {lang === 'en' ? 'हिं' : 'EN'}
    </button>
  );
}
