'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '@/lib/contract';
import { words, type Words } from '@/lib/copy';
import { rememberLang } from '@/lib/lang';

type LangValue = { lang: Lang; words: Words; setLang: (lang: Lang) => void };

const LangContext = createContext<LangValue>({ lang: 'en', words: words.en, setLang: () => {} });

/** Client components: the chosen language and the shared words in it. */
export function useLang(): LangValue {
  return useContext(LangContext);
}

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState(initial);
  const value = useMemo<LangValue>(
    () => ({
      lang,
      words: words[lang],
      setLang: (next) => {
        rememberLang(next);
        setLangState(next);
        // Server components read the cookie, so they are rendered again.
        router.refresh();
      },
    }),
    [lang, router],
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
