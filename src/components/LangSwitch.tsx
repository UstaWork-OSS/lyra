'use client';

import { useLang } from '@/components/LangProvider';

const LANGS = [
  { lang: 'en', label: 'EN', name: 'English' },
  { lang: 'tr', label: 'TR', name: 'Türkçe' },
] as const;

export function LangSwitch() {
  const { lang: current, words, setLang } = useLang();
  return (
    <div className="segmented lang-switch" role="group" aria-label={words.nav.language}>
      {LANGS.map(({ lang, label, name }) => (
        <button key={lang} type="button" lang={lang} title={name} aria-pressed={lang === current} onClick={() => setLang(lang)}>
          {label}
        </button>
      ))}
    </div>
  );
}
