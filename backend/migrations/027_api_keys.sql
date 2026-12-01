-- Long-lived API keys for scripts and automation.
--
-- Browser logins use 12-hour JWTs, which is fine for people but useless
-- for anything that runs unattended (upload scripts, Claude, etc.). An
-- API key acts as the user who created it, with that user's CURRENT role
-- and organization (looked up on every request), so demoting or deleting
-- the user immediately limits or kills their keys.
--
-- Only the SHA-256 hash is stored; the raw key is shown once at creation.
-- key_prefix (first few chars) is kept so people can tell keys apart.

CREATE TABLE api_keys (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  key_prefix    TEXT NOT NULL,
  key_hash      TEXT NOT NULL UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ
);

CREATE INDEX idx_api_keys_user_id ON api_keys(user_id);
