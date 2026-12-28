import type { Metadata } from 'next';
import { studioToday } from '@/lib/format';
import { requestLang } from '@/lib/request-lang';
import { requireAdmin } from '../access';
import { DashboardScreen } from './_components/DashboardScreen';
import { dashboardWords } from './copy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return { title: dashboardWords[await requestLang()].title };
}

export default async function DashboardPage() {
  await requireAdmin('/dashboard');
  return (
    <main id="main" className="page">
      <DashboardScreen today={studioToday()} />
    </main>
  );
}
