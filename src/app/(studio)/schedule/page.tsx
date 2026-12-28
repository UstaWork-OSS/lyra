import type { Metadata } from 'next';
import { studioToday } from '@/lib/format';
import { requestLang } from '@/lib/request-lang';
import { requireUser } from '../access';
import { ScheduleScreen } from './_components/ScheduleScreen';
import { scheduleWords } from './copy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return { title: scheduleWords[await requestLang()].title };
}

export default async function SchedulePage() {
  await requireUser('/schedule');
  return (
    <main id="main" className="page">
      <ScheduleScreen today={studioToday()} />
    </main>
  );
}
