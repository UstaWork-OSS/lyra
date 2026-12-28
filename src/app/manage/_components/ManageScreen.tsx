'use client';

import { LoadingState } from '@/components/LoadingState';
import { useManageToken } from '../use-manage-token';
import { BookingPanel } from './BookingPanel';
import { LookupForm } from './LookupForm';
import { ManageFrame } from './ManageFrame';

/** The private link's page: the booking, or the form that finds it when there is no token. */
export function ManageScreen() {
  const token = useManageToken();
  if (token) return <BookingPanel key={token} token={token} />;
  return <ManageFrame>{token === null ? <LoadingState /> : <LookupForm />}</ManageFrame>;
}
