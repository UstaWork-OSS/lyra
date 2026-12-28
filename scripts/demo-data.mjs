// The product's demo data: what a preview shows so people can try every
// screen. It runs inside the transaction of scripts/demo.mjs, on previews
// only, and again when a preview's data is reset. A live site never runs it.
//
// Every visit has an id made from its date, specialist and time, so a second
// run on the same day adds nothing and one on a later day fills in new days.
import { createHash, randomBytes, randomInt, scryptSync } from 'node:crypto';

const DAY = 24 * 60 * 60 * 1000;
const DAYS_AROUND = 14;
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

const CLIENTS = [
  'Ayşe Demir', 'Mehmet Şahin', 'Zeynep Çelik', 'Emre Koç', 'Defne Öztürk', 'Burak Aksoy',
  'Ece Polat', 'Kerem Doğan', 'Naz Güneş', 'Oliver Smith', 'Mert Kurt', 'İpek Yıldız',
  'Emma Brown', 'Ozan Tekin', 'Derya Aslan', 'Cem Erdem', 'Sophie Martin', 'Leyla Uçar',
];

// [specialist, service, time], inside the shifts of the launch data. There are
// as many as there are clients, so nobody is in two places at once.
const SLOTS = [
  [1, 1, '09:00'], [1, 2, '10:30'], [1, 1, '11:15'], [1, 1, '14:00'], [1, 6, '15:30'],
  [2, 3, '11:00'], [2, 4, '12:30'], [2, 3, '16:00'], [2, 3, '17:30'],
  [3, 5, '10:00'], [3, 5, '11:00'], [3, 5, '13:00'], [3, 5, '15:00'], [3, 5, '17:00'],
  [4, 6, '09:30'], [4, 2, '10:15'], [4, 4, '13:00'], [4, 6, '15:00'],
];

// First and last weekday of each specialist, 1 = Monday.
const WORKDAYS = { 1: [1, 5], 2: [2, 6], 3: [1, 6], 4: [1, 6] };

const launchId = (kind, number) => `${kind}0000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const serviceId = (number) => launchId(2, number);
const staffId = (number) => launchId(3, number);
const clientId = (number) => launchId(4, number);

const bookingCode = () => Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

function emailOf(name) {
  const plain = name.replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return `${plain.replace(/[^a-z]+/g, '.')}@client.example`;
}

/** The sample visits around a date ('YYYY-MM-DD'). The same date always gives the same ones. */
export function demoVisits(today) {
  const visits = [];
  for (let offset = -DAYS_AROUND; offset <= DAYS_AROUND; offset += 1) {
    const day = new Date(Date.parse(`${today}T00:00:00Z`) + offset * DAY);
    const date = day.toISOString().slice(0, 10);
    const weekday = day.getUTCDay() || 7;
    SLOTS.forEach(([staff, service, time], index) => {
      const [first, last] = WORKDAYS[staff];
      if (weekday < first || weekday > last) return;
      const hash = createHash('md5').update(`${date}:${staff}:${time}`).digest('hex');
      const chance = Number.parseInt(hash.slice(0, 4), 16) % 100;
      if (chance >= 65) return;
      visits.push({
        id: `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20)}`,
        code: bookingCode(),
        client_id: clientId(((index + (day.getTime() / DAY) * 5) % CLIENTS.length) + 1),
        service_id: serviceId(service),
        staff_id: staffId(staff),
        starts: `${date} ${time}`,
        lang: chance % 4 === 0 ? 'en' : 'tr',
        outcome: chance < 5 ? 'cancelled' : chance < 9 ? 'no_show' : 'completed',
      });
    });
  }
  return visits;
}

async function addClients(client) {
  const rows = CLIENTS.map((name, index) => ({
    id: clientId(index + 1),
    name,
    email: emailOf(name),
    phone: `+90 500 000 00 ${String(index + 1).padStart(2, '0')}`,
  }));
  await client.query(
    `INSERT INTO clients (id, name, email, phone)
     SELECT id, name, email, phone FROM jsonb_to_recordset($1::jsonb) AS x (id uuid, name text, email text, phone text)
     ON CONFLICT DO NOTHING`,
    [JSON.stringify(rows)],
  );
}

/** Leaves alone whatever was edited in the preview: what no longer fits is not added. */
async function addVisits(client, today) {
  await client.query(
    `INSERT INTO bookings (id, code, client_id, service_id, staff_id, service_name_en, service_name_tr, duration_minutes,
       price_kurus, contact_name, contact_email, contact_phone, lang, status, starts_at, ends_at, scheduled_at, created_at)
     SELECT x.id, x.code, c.id, s.id, p.id, s.name_en, s.name_tr, s.duration_minutes,
       s.price_kurus, c.name, c.email, c.phone, x.lang,
       CASE WHEN x.outcome = 'cancelled' THEN 'cancelled'
            WHEN t.ends_at <= now() THEN x.outcome
            WHEN t.starts_at <= now() THEN 'checked_in'
            ELSE 'confirmed' END,
       t.starts_at, t.ends_at,
       t.starts_at, -- as if just chosen, so no reminder goes to a made-up address
       least(now(), t.starts_at - interval '3 days')
     FROM jsonb_to_recordset($1::jsonb) AS x
       (id uuid, code text, client_id uuid, service_id uuid, staff_id uuid, starts timestamp, lang text, outcome text)
     JOIN clients c ON c.id = x.client_id AND c.erased_at IS NULL
     JOIN services s ON s.id = x.service_id AND s.active
     JOIN staff p ON p.id = x.staff_id AND p.active
     CROSS JOIN LATERAL (
       SELECT x.starts AT TIME ZONE 'Europe/Istanbul' AS starts_at,
              x.starts AT TIME ZONE 'Europe/Istanbul' + make_interval(mins => s.duration_minutes) AS ends_at
     ) t
     WHERE NOT EXISTS (SELECT 1 FROM time_off o
                       WHERE o.staff_id = p.id AND o.starts_at < t.ends_at AND o.ends_at > t.starts_at)
     ON CONFLICT DO NOTHING`,
    [JSON.stringify(demoVisits(today))],
  );
}

/** One afternoon off for a specialist, unless there are visits in it. */
async function addTimeOff(client, today) {
  await client.query(
    `INSERT INTO time_off (id, staff_id, starts_at, ends_at, reason)
     SELECT $1::uuid, p.id, t.starts_at, t.starts_at + interval '4 hours', 'Eğitim / Training'
     FROM staff p CROSS JOIN LATERAL (
       SELECT ($3::date + 3 + time '15:00') AT TIME ZONE 'Europe/Istanbul' AS starts_at
     ) t
     WHERE p.id = $2 AND NOT EXISTS (
       SELECT 1 FROM bookings b WHERE b.staff_id = p.id AND b.status <> 'cancelled'
         AND b.starts_at < t.starts_at + interval '4 hours' AND b.ends_at > t.starts_at)
     ON CONFLICT DO NOTHING`,
    [launchId(5, 1), staffId(3), today],
  );
}

/** The same format as src/lib/server/password.ts, which this script cannot import in the image. */
function hashPassword(password) {
  const [N, r, p] = [2 ** 15, 8, 3];
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/** Only for an account that was handed over whole. The staff one belongs to the first specialist. */
async function addLogins(client, accounts) {
  const people = [
    { role: 'admin', name: 'Lyra Admin', staff: null },
    { role: 'staff', name: 'Elif Kaya', staff: staffId(1) },
  ];
  for (const { role, name, staff } of people) {
    const { email, password } = accounts?.[role] ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) continue;
    await client.query(
      `INSERT INTO users (name, email, role, staff_id, password_hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [name, email.trim().toLowerCase(), role, staff, hashPassword(password)],
    );
  }
}

// client:   a connected pg client inside a transaction.
// accounts: the demo accounts by role ({} without sign-in).
export async function demoData(client, accounts) {
  const { rows } = await client.query(
    `SELECT to_char(now() AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS today`,
  );
  const today = rows[0].today;
  await addClients(client);
  await addTimeOff(client, today);
  await addVisits(client, today);
  await addLogins(client, accounts);
}
