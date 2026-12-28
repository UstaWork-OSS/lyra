import { db } from '@/lib/db';
import type { BookingRules, BusinessHours, Category, Service, SettingsInput, Specialist, StudioResponse } from '@/lib/contract';
import { localDate, TIMEZONE } from './time';
import type { Db } from './transaction';

type SettingsRow = {
  name: string;
  tagline_en: string;
  tagline_tr: string;
  address: string;
  phone: string | null;
  email: string | null;
  slot_interval_minutes: number;
  min_notice_hours: number;
  window_days: number;
  change_cutoff_hours: number;
};

export async function loadHours(on: Db): Promise<BusinessHours[]> {
  const { rows } = await on.query<BusinessHours>(
    `SELECT weekday, closed, to_char(open_time, 'HH24:MI') AS open, to_char(close_time, 'HH24:MI') AS close
     FROM business_hours ORDER BY weekday`,
  );
  return rows;
}

export async function loadSettings(on: Db): Promise<SettingsInput> {
  const { rows } = await on.query<SettingsRow>('SELECT * FROM studio_settings');
  const row = rows[0];
  const rules: BookingRules = {
    slotIntervalMinutes: row.slot_interval_minutes,
    minNoticeHours: row.min_notice_hours,
    windowDays: row.window_days,
    changeCutoffHours: row.change_cutoff_hours,
  };
  return {
    business: {
      name: row.name,
      tagline: { en: row.tagline_en, tr: row.tagline_tr },
      address: row.address,
      phone: row.phone,
      email: row.email,
    },
    hours: await loadHours(on),
    rules,
  };
}

export const SERVICE_COLUMNS = `id, category_id AS "categoryId",
  json_build_object('en', name_en, 'tr', name_tr) AS name,
  json_build_object('en', description_en, 'tr', description_tr) AS description,
  duration_minutes AS "durationMinutes", price_kurus AS "priceKurus"`;

export const CATEGORY_COLUMNS = `id, json_build_object('en', name_en, 'tr', name_tr) AS name, sort_order AS "sortOrder"`;

/** What anyone may see: the studio and what can be booked there now. */
export async function getStudio(): Promise<StudioResponse> {
  const pool = db();
  const [settings, categories, services, specialists] = await Promise.all([
    loadSettings(pool),
    pool.query<Category>(
      `SELECT ${CATEGORY_COLUMNS} FROM categories c
       WHERE EXISTS (SELECT 1 FROM services s WHERE s.category_id = c.id AND s.active)
       ORDER BY sort_order, name_en`,
    ),
    pool.query<Service>(`SELECT ${SERVICE_COLUMNS} FROM services WHERE active ORDER BY created_at, name_en`),
    pool.query<Specialist>(
      `SELECT p.id, p.name, json_build_object('en', p.title_en, 'tr', p.title_tr) AS title,
              ARRAY(SELECT x.service_id::text FROM staff_services x JOIN services s ON s.id = x.service_id AND s.active
                    WHERE x.staff_id = p.id ORDER BY 1) AS "serviceIds"
       FROM staff p WHERE p.active ORDER BY p.created_at, p.name`,
    ),
  ]);
  return {
    business: { ...settings.business, timezone: TIMEZONE },
    hours: settings.hours,
    rules: settings.rules,
    categories: categories.rows,
    services: services.rows,
    specialists: specialists.rows,
    today: localDate(new Date()),
  };
}
