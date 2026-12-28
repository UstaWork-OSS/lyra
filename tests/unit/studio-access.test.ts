import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAdmin, requireUser } from '@/app/(studio)/access';
import type { Role, SessionUser } from '@/lib/contract';

const getSession = vi.hoisted(() => vi.fn<() => Promise<SessionUser | null>>());

vi.mock('@/lib/server/session', () => ({ getSession }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

const signedInAs = (role: Role): SessionUser => ({ id: '1', name: 'Ada', email: 'ada@studio.example', role, staffId: null });

beforeEach(() => {
  getSession.mockReset();
});

describe('requireAdmin', () => {
  it('sends a visitor to sign in and back to the page', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireAdmin('/admin')).rejects.toThrow('redirect /signin?next=%2Fadmin');
    await expect(requireAdmin('/dashboard')).rejects.toThrow('redirect /signin?next=%2Fdashboard');
  });

  it('sends staff to the schedule', async () => {
    getSession.mockResolvedValue(signedInAs('staff'));
    await expect(requireAdmin('/admin')).rejects.toThrow('redirect /schedule');
  });

  it('lets an administrator through', async () => {
    getSession.mockResolvedValue(signedInAs('admin'));
    await expect(requireAdmin('/admin')).resolves.toBeUndefined();
  });

  it('lets nobody through when the session cannot be checked', async () => {
    getSession.mockRejectedValue(new Error('database is away'));
    await expect(requireAdmin('/admin')).rejects.toThrow('database is away');
  });
});

describe('requireUser', () => {
  it('sends a visitor to sign in and back to the whole address', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireUser('/availability?staff=7')).rejects.toThrow('redirect /signin?next=%2Favailability%3Fstaff%3D7');
  });

  it('gives the page whoever is signed in', async () => {
    getSession.mockResolvedValue(signedInAs('staff'));
    await expect(requireUser('/schedule')).resolves.toMatchObject({ role: 'staff', staffId: null });
  });

  it('lets nobody through when the session cannot be checked', async () => {
    getSession.mockRejectedValue(new Error('database is away'));
    await expect(requireUser('/schedule')).rejects.toThrow('database is away');
  });
});
