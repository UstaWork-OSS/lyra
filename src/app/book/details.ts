import type { FailureFields } from '@/lib/api-client';

export type Details = { name: string; email: string; phone: string; note: string };

export const NO_DETAILS: Details = { name: '', email: '', phone: '', note: '' };
export const DETAIL_NAMES = ['name', 'email', 'phone', 'note'] as const;

/** What is wrong with the contact details, by field, before they are sent. The server checks them again. */
export function checkDetails({ name, email, phone }: Details): FailureFields {
  const problems: FailureFields = {};
  if (!name.trim()) problems.name = 'required';
  if (!email.trim()) problems.email = 'required';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) problems.email = 'invalid';
  const digits = phone.replace(/\D/g, '').length;
  if (!phone.trim()) problems.phone = 'required';
  else if (!/^[\d\s()+.-]+$/.test(phone) || digits < 7 || digits > 15) problems.phone = 'invalid';
  return problems;
}
