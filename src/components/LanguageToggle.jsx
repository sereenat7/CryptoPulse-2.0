import { useLanguage } from '../i18n/LanguageContext';

export default function LanguageToggle() {
  const { lang, toggle } = useLanguage();

  return (
    <button
      onClick={toggle}
      style={{
        background: 'rgba(139,92,246,0.15)',
        border: '1px solid rgba(139,92,246,0.3)',
        borderRadius: 8,
        padding: '6px 14px',
        color: '#c4b5fd',
        cursor: 'pointer',
        fontSize: '0.85rem',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        transition: 'all 0.2s',
      }}
      onMouseEnter={e => { e.target.style.background = 'rgba(139,92,246,0.3)'; }}
      onMouseLeave={e => { e.target.style.background = 'rgba(139,92,246,0.15)'; }}
      title={lang === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
    >
      <span style={{ fontSize: '1rem' }}>🌐</span>
      {lang === 'en' ? 'हिं' : 'EN'}
    </button>
  );
}
