import { noContent, route, type WithId } from '@/lib/server/http';
import { requireId } from '@/lib/server/input';
import { requireUser } from '@/lib/server/session';
import { deleteTimeOff } from '@/lib/server/staff-time';

export const dynamic = 'force-dynamic';

export const DELETE = route<WithId>(async (_request, { params }) => {
  const user = await requireUser();
  await deleteTimeOff(user, requireId((await params).id));
  return noContent();
});
