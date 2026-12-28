import type { Metadata } from 'next';
import { accessWords } from '@/app/signin/copy';
import { requestLang } from '@/lib/request-lang';
import { SetupScreen } from './_components/SetupScreen';

export async function generateMetadata(): Promise<Metadata> {
  return { title: accessWords[await requestLang()].setup.title, robots: { index: false, follow: false } };
}

export default function SetupPage() {
  return (
    <main id="main" className="page">
      <SetupScreen />
    </main>
  );
}
