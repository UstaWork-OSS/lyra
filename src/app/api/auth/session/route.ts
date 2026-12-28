import type { SessionResponse } from '@/lib/contract';
import { json, route } from '@/lib/server/http';
import { requireUser } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json<SessionResponse>({ user: await requireUser() }));
