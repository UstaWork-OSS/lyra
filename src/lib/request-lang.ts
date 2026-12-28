import { cookies } from 'next/headers';
import type { Lang } from '@/lib/contract';
import { LANG_COOKIE, langFrom } from '@/lib/lang';

/** Server components only: the language this visitor chose. */
export async function requestLang(): Promise<Lang> {
  return langFrom((await cookies()).get(LANG_COOKIE)?.value);
}
