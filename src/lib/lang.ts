import type { Lang } from '@/lib/contract';

export const LANG_COOKIE = 'lang';

/** The language a cookie names; English when it names none we have. */
export function langFrom(value: string | undefined): Lang {
  return value === 'tr' ? 'tr' : 'en';
}

/** Browser only: remembers the choice for a year and tells the page. */
export function rememberLang(lang: Lang): void {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = lang;
}
