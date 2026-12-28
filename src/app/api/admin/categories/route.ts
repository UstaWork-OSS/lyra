import type { CategoryResponse } from '@/lib/contract';
import { createCategory, readCategory } from '@/lib/server/catalog';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const admin = await requireAdmin();
  const category = readCategory(new Input(await readJson(request)));
  return json<CategoryResponse>({ category: await createCategory(admin, category) }, 201);
});
