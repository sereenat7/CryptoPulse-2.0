import { createContext, useContext, useState, useCallback } from 'react';
import en from './en.json';
import hi from './hi.json';

const translations = { en, hi };

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('cryptplus_lang') || 'en'; }
    catch { return 'en'; }
  });

  const switchLang = useCallback((newLang) => {
    setLang(newLang);
    try { localStorage.setItem('cryptplus_lang', newLang); } catch { /* ignore */ }
  }, []);

  const toggle = useCallback(() => {
    switchLang(lang === 'en' ? 'hi' : 'en');
  }, [lang, switchLang]);

  const t = useCallback((key) => {
    const parts = key.split('.');
    let val = translations[lang];
    for (const p of parts) {
      val = val?.[p];
    }
    if (val !== undefined) return val;
    // fallback to English
    let fallback = translations.en;
    for (const p of parts) {
      fallback = fallback?.[p];
    }
    return fallback ?? key;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang: switchLang, toggle, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}

export default LanguageContext;
