import { db } from '@/lib/db';
import type { BusinessHours, SessionUser, SettingsInput, SettingsResponse, Weekday } from '@/lib/contract';
import { recheckAccess } from './access';
import { recordAudit } from './audit';
import type { Input } from './input';
import { loadSettings } from './studio';
import { TIMEZONE } from './time';
import { transaction, type Db } from './transaction';

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** All seven days, each once. A closed day has no times. */
function readHours(input: Input): BusinessHours[] {
  const hours = input.list('hours', WEEKDAYS.length).map((day): BusinessHours => {
    const [weekday, closed] = [day.oneOf('weekday', WEEKDAYS), day.boolean('closed')];
    if (closed) return { weekday, closed, open: null, close: null };
    const [open, close] = [day.time('open'), day.time('close')];
    if (open && close && close <= open) day.fail('close', 'invalid');
    return { weekday, closed, open, close };
  });
  if (new Set(hours.map((day) => day.weekday)).size !== WEEKDAYS.length) input.fail('hours', 'invalid');
  return hours.sort((a, b) => a.weekday - b.weekday);
}

export function readSettings(input: Input): SettingsInput {
  const [business, rules] = [input.nested('business'), input.nested('rules')];
  const settings = {
    business: {
      name: business.text('name', { max: 80 }),
      tagline: business.localized('tagline', { max: 160, min: 0 }),
      address: business.text('address', { max: 200 }),
      phone: business.has('phone') ? business.phone('phone') : null,
      email: business.has('email') ? business.email('email') : null,
    },
    hours: readHours(input),
    rules: {
      slotIntervalMinutes: rules.integer('slotIntervalMinutes', 5, 120),
      minNoticeHours: rules.integer('minNoticeHours', 0, 720),
      windowDays: rules.integer('windowDays', 1, 365),
      changeCutoffHours: rules.integer('changeCutoffHours', 0, 720),
    },
  };
  input.check();
  return settings;
}

export async function getSettings(on: Db = db()): Promise<SettingsResponse> {
  return { ...(await loadSettings(on)), timezone: TIMEZONE };
}

/** Visits already booked stay, also when they now fall outside the opening hours. */
export async function saveSettings(admin: SessionUser, input: SettingsInput): Promise<SettingsResponse> {
  const { business, hours, rules } = input;
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    await tx.query(
      `UPDATE studio_settings SET name = $1, tagline_en = $2, tagline_tr = $3, address = $4, phone = $5, email = $6,
         slot_interval_minutes = $7, min_notice_hours = $8, window_days = $9, change_cutoff_hours = $10, updated_at = now()`,
      [
        business.name,
        business.tagline.en,
        business.tagline.tr,
        business.address,
        business.phone,
        business.email,
        rules.slotIntervalMinutes,
        rules.minNoticeHours,
        rules.windowDays,
        rules.changeCutoffHours,
      ],
    );
    await tx.query(
      `INSERT INTO business_hours (weekday, closed, open_time, close_time)
       SELECT * FROM unnest($1::smallint[], $2::boolean[], $3::time[], $4::time[])
       ON CONFLICT (weekday) DO UPDATE
         SET closed = excluded.closed, open_time = excluded.open_time, close_time = excluded.close_time`,
      [
        hours.map((day) => day.weekday),
        hours.map((day) => day.closed),
        hours.map((day) => day.open),
        hours.map((day) => day.close),
      ],
    );
    await recordAudit(tx, admin, 'settings_changed', business.name);
    return getSettings(tx);
  });
}
