import { json, route } from '@/lib/server/http';
import { getStudio } from '@/lib/server/studio';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json(await getStudio()));
