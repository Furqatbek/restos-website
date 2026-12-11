// Single source of truth for the site's locales and URL helpers.
// Order matters: it drives the language switcher and hreflang output.
// Buyers here read Uzbek and Russian; English is third.
export const LOCALES = ['uz', 'ru', 'en', 'uz-cyr', 'kaa'];
export const DEFAULT_LOCALE = 'uz';

// BCP-47 values for the <html lang> attribute.
export const HTML_LANG = {
  en: 'en',
  ru: 'ru',
  uz: 'uz',
  'uz-cyr': 'uz-Cyrl',
  kaa: 'kaa',
};

// OpenGraph locale codes.
export const OG_LOCALE = {
  en: 'en_US',
  ru: 'ru_RU',
  uz: 'uz_UZ',
  'uz-cyr': 'uz_Cyrl_UZ',
  kaa: 'kaa_UZ',
};

export function isLocale(x) {
  return LOCALES.includes(x);
}

// Prefix an app path with the active locale: localePath('ru', '/about') -> '/ru/about'.
// Anchors and same-page hashes are preserved.
export function localePath(lang, path = '/') {
  const l = isLocale(lang) ? lang : DEFAULT_LOCALE;
  if (!path || path === '/') return `/${l}`;
  if (path.startsWith('#')) return `/${l}${path === '#' ? '' : path}`;
  return `/${l}${path.startsWith('/') ? path : `/${path}`}`;
}

// Which language an address without a language prefix (restos.uz/) opens in.
// 1. The language the visitor chose before (the restos-lang cookie).
// 2. Their device language, when it is Russian, Uzbek or Karakalpak.
// 3. Otherwise Uzbek.
// English is NOT picked from the device language: it is the factory setting on
// most phones and what most automated visitors send, and the people this site
// is for read Uzbek. A visitor who wants English chooses it in the switcher,
// and that choice is remembered by the cookie.
const AUTO_DETECTED = LOCALES.filter((l) => l !== 'en');

export function pickLocale(cookieValue, acceptLanguage) {
  if (cookieValue && LOCALES.includes(cookieValue)) return cookieValue;
  const wanted = String(acceptLanguage || '').split(',').map((p) => p.split(';')[0].trim().toLowerCase());
  for (const w of wanted) {
    if (AUTO_DETECTED.includes(w)) return w;
    const base = w.split('-')[0];
    if (base === 'uz' && (w.includes('cyrl') || w.includes('cyr'))) return 'uz-cyr';
    if (AUTO_DETECTED.includes(base)) return base;
  }
  return DEFAULT_LOCALE;
}
