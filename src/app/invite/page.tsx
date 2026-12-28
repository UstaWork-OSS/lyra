import type { Metadata } from 'next';
import { accessWords } from '@/app/signin/copy';
import { requestLang } from '@/lib/request-lang';
import { InviteScreen } from './_components/InviteScreen';

export async function generateMetadata(): Promise<Metadata> {
  return { title: accessWords[await requestLang()].invite.title, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default function InvitePage() {
  return (
    <main id="main" className="page">
      <InviteScreen />
    </main>
  );
}
