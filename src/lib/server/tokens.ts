import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { appUrl } from '@/lib/env';
import { appKey } from '@/lib/secret';

// Without 0, 1, I, L, O and U, which are easy to misread.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE = /^[2-9A-HJKMNP-TV-Z]{10}$/;

export function newBookingCode(): string {
  return Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** A code as a person types it: any case, with spaces or dashes. */
export function normalizeCode(value: string): string | null {
  const code = value.replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(code) ? code : null;
}

const signature = (code: string): Buffer => createHmac('sha256', appKey('manage-link')).update(code).digest();

/** The secret of a client's private link. */
export function manageToken(code: string): string {
  return `${code}.${signature(code).toString('base64url')}`;
}

/** The booking code a private link stands for, or null when it was not made here. */
export function readManageToken(token: string | null): string | null {
  const [code, mac, ...rest] = (token ?? '').split('.');
  if (!mac || rest.length > 0 || !CODE.test(code)) return null;
  const given = Buffer.from(mac, 'base64url');
  const expected = signature(code);
  return given.length === expected.length && timingSafeEqual(given, expected) ? code : null;
}

/** The token sits after the #, so it never reaches a server log. */
export function manageUrl(token: string): string {
  return `${appUrl().origin}/manage#${token}`;
}

/** Opens the page where someone chooses their password. */
export function inviteUrl(token: string): string {
  return `${appUrl().origin}/invite#${token}`;
}

/** A token for a session, an invite or a password link. Only its hash is ever stored. */
export const newSecretToken = (): string => randomBytes(32).toString('base64url');

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
