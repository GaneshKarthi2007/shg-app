import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ta from '../locales/ta.json';
import en from '../locales/en.json';

export type SupportedLanguage = 'ta' | 'en';

const STORAGE_KEY = 'shg_language';

function getInitialLanguage(): SupportedLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ta') {
      return saved;
    }
  } catch {
    // Ignore storage errors (private mode / restricted WebView)
  }
  return 'ta';
}

const initialLanguage = getInitialLanguage();

void i18n.use(initReactI18next).init({
  resources: {
    ta: { translation: ta },
    en: { translation: en },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

function applyDocumentLanguage(lang: SupportedLanguage): void {
  document.documentElement.lang = lang;
  document.title =
    lang === 'ta'
      ? 'சுயஉதவி குழு பதிவேடு · SHG App'
      : 'SHG App — Digital Register';
}

export function setAppLanguage(lang: SupportedLanguage): void {
  void i18n.changeLanguage(lang);
  applyDocumentLanguage(lang);
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

applyDocumentLanguage(initialLanguage);

export default i18n;

