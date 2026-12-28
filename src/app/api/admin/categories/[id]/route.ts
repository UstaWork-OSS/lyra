import type { CategoryResponse } from '@/lib/contract';
import { deleteCategory, readCategory, updateCategory } from '@/lib/server/catalog';
import { json, noContent, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const PATCH = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const id = requireId((await params).id);
  const category = readCategory(new Input(await readJson(request)));
  return json<CategoryResponse>({ category: await updateCategory(admin, id, category) });
});

export const DELETE = route<WithId>(async (_request, { params }) => {
  const admin = await requireAdmin();
  await deleteCategory(admin, requireId((await params).id));
  return noContent();
});
