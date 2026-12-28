-- Lyra's tables. Everything here is new, so the previous version of the
-- application keeps working while this runs.
SET LOCAL lock_timeout = '5s';

-- Lets one exclusion constraint compare a staff id and a time range.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- One business, one location: a single row.
CREATE TABLE studio_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  name text NOT NULL,
  tagline_en text NOT NULL,
  tagline_tr text NOT NULL,
  address text NOT NULL,
  phone text,
  email text,
  slot_interval_minutes integer NOT NULL CHECK (slot_interval_minutes BETWEEN 5 AND 120),
  min_notice_hours integer NOT NULL CHECK (min_notice_hours BETWEEN 0 AND 720),
  window_days integer NOT NULL CHECK (window_days BETWEEN 1 AND 365),
  change_cutoff_hours integer NOT NULL CHECK (change_cutoff_hours BETWEEN 0 AND 720),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Weekday: 1 = Monday ... 7 = Sunday. Times are local to Europe/Istanbul.
CREATE TABLE business_hours (
  weekday smallint PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
  closed boolean NOT NULL,
  open_time time,
  close_time time,
  CHECK (closed OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time))
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en text NOT NULL,
  name_tr text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  name_en text NOT NULL,
  name_tr text NOT NULL,
  description_en text NOT NULL DEFAULT '',
  description_tr text NOT NULL DEFAULT '',
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 5 AND 480),
  price_kurus integer NOT NULL CHECK (price_kurus >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX services_category_idx ON services (category_id);

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  title_en text NOT NULL DEFAULT '',
  title_tr text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_services (
  staff_id uuid NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services (id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, service_id)
);
CREATE INDEX staff_services_service_idx ON staff_services (service_id);

CREATE TABLE work_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time time NOT NULL,
  end_time time NOT NULL,
  CHECK (end_time > start_time),
  UNIQUE (staff_id, weekday, start_time)
);

CREATE TABLE time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX time_off_staff_idx ON time_off (staff_id, starts_at);

CREATE TABLE clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  erased_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX clients_email_key ON clients (lower(email)) WHERE erased_at IS NULL;

-- What was booked is copied here, so later edits to a service or a client
-- never rewrite a visit.
CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  client_id uuid NOT NULL REFERENCES clients (id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES services (id) ON DELETE RESTRICT,
  staff_id uuid NOT NULL REFERENCES staff (id) ON DELETE RESTRICT,
  service_name_en text NOT NULL,
  service_name_tr text NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  price_kurus integer NOT NULL CHECK (price_kurus >= 0),
  contact_name text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text NOT NULL,
  note text,
  lang text NOT NULL CHECK (lang IN ('en', 'tr')),
  status text NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'checked_in', 'completed', 'no_show', 'cancelled')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  -- When the current time was chosen: a visit booked or moved inside the
  -- reminder period needs no reminder.
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);
CREATE INDEX bookings_starts_idx ON bookings (starts_at);
CREATE INDEX bookings_client_idx ON bookings (client_id, starts_at);
CREATE INDEX bookings_service_idx ON bookings (service_id);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('staff', 'admin')),
  staff_id uuid UNIQUE REFERENCES staff (id) ON DELETE RESTRICT,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (role = 'admin' OR staff_id IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

-- Only the hash of a session token is kept.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

-- A sign-in exists only once its invite was accepted.
CREATE TABLE invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('staff', 'admin')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX invites_pending_key ON invites (staff_id) WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  resets_at timestamptz NOT NULL
);
CREATE INDEX rate_limits_reset_idx ON rate_limits (resets_at);

-- The studio's own mail account. The password is encrypted by the server.
CREATE TABLE email_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  host text NOT NULL,
  port integer NOT NULL CHECK (port IN (465, 587)),
  username text NOT NULL,
  password_encrypted text NOT NULL,
  from_address text NOT NULL,
  reminder_hours integer NOT NULL CHECK (reminder_hours BETWEEN 1 AND 168),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Holds no address or text: both are read from the visit when it is sent.
CREATE TABLE email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('confirmation', 'change', 'cancellation', 'reminder')),
  visit_starts_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX email_outbox_due_idx ON email_outbox (next_attempt_at) WHERE status = 'pending';
CREATE INDEX email_outbox_booking_idx ON email_outbox (booking_id);
CREATE UNIQUE INDEX email_outbox_reminder_key ON email_outbox (booking_id, visit_starts_at) WHERE kind = 'reminder';

-- The actor's name is copied, so an entry still reads after a sign-in is gone.
CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  action text NOT NULL,
  subject text NOT NULL
);
CREATE INDEX audit_log_at_idx ON audit_log (at DESC, id);
