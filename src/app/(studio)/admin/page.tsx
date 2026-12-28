import type { Metadata } from 'next';
import { requestLang } from '@/lib/request-lang';
import { requireAdmin } from '../access';
import { AdminScreen } from './_components/AdminScreen';
import { adminWords } from './copy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return { title: adminWords[await requestLang()].title };
}

export default async function AdminPage() {
  await requireAdmin('/admin');
  return (
    <main id="main" className="page">
      <AdminScreen />
    </main>
  );
}
