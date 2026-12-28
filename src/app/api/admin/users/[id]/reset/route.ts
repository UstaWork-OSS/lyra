import type { ResetUserPasswordResponse } from '@/lib/contract';
import { json, route, type WithId } from '@/lib/server/http';
import { requireId } from '@/lib/server/input';
import { resetUserPassword } from '@/lib/server/password-reset';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route<WithId>(async (_request, { params }) => {
  const admin = await requireAdmin();
  return json<ResetUserPasswordResponse>(await resetUserPassword(admin, requireId((await params).id)), 201);
});
