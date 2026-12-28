'use client';

import { useLang } from '@/components/LangProvider';
import type { BookingStatus } from '@/lib/contract';

const TONES: Record<BookingStatus, string> = {
  confirmed: 'badge-info',
  checked_in: 'badge-warning',
  completed: 'badge-positive',
  no_show: 'badge-negative',
  cancelled: '',
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const { words } = useLang();
  return <span className={`badge ${TONES[status]}`}>{words.status[status]}</span>;
}
