-- The whole database. The server runs this at every start; it only creates what is missing.
-- Columns called "sealed" are encrypted by the server, so a stolen copy of the database can't be read.

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY,
  -- A keyed fingerprint of the email. It finds an account without showing the address.
  email_key     bytea NOT NULL UNIQUE,
  role          text NOT NULL CHECK (role IN ('brand', 'creator', 'reviewer')),
  password_hash text NOT NULL,
  -- The email, profile, legal details and settings.
  sealed        bytea NOT NULL,
  created_at    timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  -- Only a fingerprint of the login, so a stolen copy can't be used to sign in.
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  used_at    timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS campaigns (
  id           text PRIMARY KEY,
  brand_id     uuid REFERENCES users ON DELETE SET NULL,
  creator_id   uuid REFERENCES users ON DELETE SET NULL,
  status       text NOT NULL CHECK (status IN ('waiting', 'accepted', 'payment_proposal', 'signing', 'payment_lock_pending', 'in_progress', 'awaiting_verification', 'under_review', 'completed', 'cancelled')),
  -- When the brand's time to check the work runs out.
  overdue_from timestamptz,
  -- Only deals that needed a manual review can be opened by a reviewer.
  was_reviewed boolean NOT NULL DEFAULT false,
  -- The work, price, contract, signatures and history.
  sealed       bytea NOT NULL,
  created_at   timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS campaigns_brand ON campaigns (brand_id);
CREATE INDEX IF NOT EXISTS campaigns_creator ON campaigns (creator_id);
CREATE INDEX IF NOT EXISTS campaigns_overdue ON campaigns (overdue_from);

CREATE TABLE IF NOT EXISTS images (
  id          text PRIMARY KEY,
  campaign_id text NOT NULL REFERENCES campaigns ON DELETE CASCADE,
  sealed      bytea NOT NULL
);
CREATE INDEX IF NOT EXISTS images_campaign ON images (campaign_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key       bytea PRIMARY KEY,
  hits      integer NOT NULL,
  resets_at timestamptz NOT NULL
);

-- Who did what, and when. Each entry's mac also covers the entry before it, so none can be changed or removed unnoticed.
CREATE TABLE IF NOT EXISTS audit_log (
  seq    bigint PRIMARY KEY,
  at     timestamptz NOT NULL,
  actor  uuid,
  role   text NOT NULL,
  event  text NOT NULL,
  target text,
  detail text,
  mac    bytea NOT NULL
);

CREATE OR REPLACE FUNCTION refuse_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The audit log can only be added to.';
END $$;
CREATE OR REPLACE TRIGGER audit_log_is_final BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_audit_change();
