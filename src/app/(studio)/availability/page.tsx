import type { Metadata } from 'next';
import { studioToday } from '@/lib/format';
import { requestLang } from '@/lib/request-lang';
import { requireUser } from '../access';
import { AvailabilityScreen } from './_components/AvailabilityScreen';
import { availabilityWords } from './copy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return { title: availabilityWords[await requestLang()].title };
}

/** /availability, or /availability?staff=<id> for an administrator. */
export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ staff?: string | string[] }> }) {
  const { staff } = await searchParams;
  const askedStaffId = typeof staff === 'string' ? staff : undefined;
  const { role, staffId } = await requireUser(
    askedStaffId ? `/availability?${new URLSearchParams({ staff: askedStaffId })}` : '/availability',
  );
  return (
    <main id="main" className="page">
      <AvailabilityScreen today={studioToday()} isAdmin={role === 'admin'} ownStaffId={staffId} askedStaffId={askedStaffId} />
    </main>
  );
}
