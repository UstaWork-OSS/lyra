-- Links with which someone who already signs in chooses a new password. Unlike
-- an invite this also works for a sign-in that belongs to no specialist. The
-- table is new, so the previous version of the application keeps working.
SET LOCAL lock_timeout = '5s';

-- Only the hash of a token is kept, and a row is deleted when its link is used.
CREATE TABLE password_resets (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_resets_user_idx ON password_resets (user_id);
