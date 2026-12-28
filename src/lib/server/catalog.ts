import { db } from '@/lib/db';
import type {
  AdminService,
  CatalogResponse,
  Category,
  CategoryInput,
  ServiceInput,
  SessionUser,
} from '@/lib/contract';
import { recheckAccess } from './access';
import { recordAudit } from './audit';
import { AppError } from './errors';
import type { Input } from './input';
import { CATEGORY_COLUMNS, SERVICE_COLUMNS } from './studio';
import { transaction, type Db } from './transaction';

const MAX_PRICE_KURUS = 100_000_000;

export function readCategory(input: Input): CategoryInput {
  const category = { name: input.localized('name', { max: 80 }), sortOrder: input.integer('sortOrder', 0, 10_000) };
  input.check();
  return category;
}

export function readService(input: Input): ServiceInput {
  const service = {
    categoryId: input.id('categoryId'),
    name: input.localized('name', { max: 80 }),
    description: input.localized('description', { max: 500, min: 0, lines: true }),
    durationMinutes: input.integer('durationMinutes', 5, 480),
    priceKurus: input.integer('priceKurus', 0, MAX_PRICE_KURUS),
    active: input.boolean('active'),
  };
  input.check();
  return service;
}

export async function getCatalog(): Promise<CatalogResponse> {
  const [categories, services] = await Promise.all([
    db().query<Category>(`SELECT ${CATEGORY_COLUMNS} FROM categories ORDER BY sort_order, name_en`),
    db().query<AdminService>(`SELECT ${SERVICE_COLUMNS}, active FROM services ORDER BY created_at, name_en`),
  ]);
  return { categories: categories.rows, services: services.rows };
}

export async function createCategory(admin: SessionUser, { name, sortOrder }: CategoryInput): Promise<Category> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const { rows } = await tx.query<Category>(
      `INSERT INTO categories (name_en, name_tr, sort_order) VALUES ($1, $2, $3) RETURNING ${CATEGORY_COLUMNS}`,
      [name.en, name.tr, sortOrder],
    );
    return rows[0];
  });
}

export async function updateCategory(
  admin: SessionUser,
  id: string,
  { name, sortOrder }: CategoryInput,
): Promise<Category> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const { rows } = await tx.query<Category>(
      `UPDATE categories SET name_en = $2, name_tr = $3, sort_order = $4 WHERE id = $1 RETURNING ${CATEGORY_COLUMNS}`,
      [id, name.en, name.tr, sortOrder],
    );
    if (!rows[0]) throw new AppError('not_found');
    return rows[0];
  });
}

export async function deleteCategory(admin: SessionUser, id: string): Promise<void> {
  await transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    // The lock keeps a service from being added between the check and the deletion.
    const { rows } = await tx.query<{ name_en: string }>('SELECT name_en FROM categories WHERE id = $1 FOR UPDATE', [id]);
    if (!rows[0]) throw new AppError('not_found');
    const services = await tx.query('SELECT 1 FROM services WHERE category_id = $1 LIMIT 1', [id]);
    if (services.rowCount) throw new AppError('in_use');
    await tx.query('DELETE FROM categories WHERE id = $1', [id]);
    await recordAudit(tx, admin, 'category_deleted', rows[0].name_en);
  });
}

async function requireCategory(tx: Db, id: string): Promise<void> {
  const { rowCount } = await tx.query('SELECT 1 FROM categories WHERE id = $1 FOR KEY SHARE', [id]);
  if (!rowCount) throw new AppError('invalid_input', { fields: { categoryId: 'invalid' } });
}

const serviceValues = (input: ServiceInput): unknown[] => [
  input.categoryId,
  input.name.en,
  input.name.tr,
  input.description.en,
  input.description.tr,
  input.durationMinutes,
  input.priceKurus,
  input.active,
];

export async function createService(admin: SessionUser, input: ServiceInput): Promise<AdminService> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    await requireCategory(tx, input.categoryId);
    const { rows } = await tx.query<AdminService>(
      `INSERT INTO services
         (category_id, name_en, name_tr, description_en, description_tr, duration_minutes, price_kurus, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${SERVICE_COLUMNS}, active`,
      serviceValues(input),
    );
    return rows[0];
  });
}

/** Visits already booked keep the name, duration and price they were booked with. */
export async function updateService(admin: SessionUser, id: string, input: ServiceInput): Promise<AdminService> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const before = await tx.query<{ active: boolean }>('SELECT active FROM services WHERE id = $1 FOR NO KEY UPDATE', [id]);
    if (!before.rows[0]) throw new AppError('not_found');
    await requireCategory(tx, input.categoryId);
    const { rows } = await tx.query<AdminService>(
      `UPDATE services SET category_id = $1, name_en = $2, name_tr = $3, description_en = $4, description_tr = $5,
         duration_minutes = $6, price_kurus = $7, active = $8
       WHERE id = $9 RETURNING ${SERVICE_COLUMNS}, active`,
      [...serviceValues(input), id],
    );
    if (before.rows[0].active && !input.active) await recordAudit(tx, admin, 'service_deactivated', input.name.en);
    return rows[0];
  });
}
