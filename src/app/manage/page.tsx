import type { Metadata } from 'next';
import { requestLang } from '@/lib/request-lang';
import { ManageScreen } from './_components/ManageScreen';
import { manageWords } from './copy';
import './manage.css';

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = manageWords[await requestLang()];
  return { title, description, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default function ManagePage() {
  return (
    <main id="main" className="page">
      <ManageScreen />
    </main>
  );
}
