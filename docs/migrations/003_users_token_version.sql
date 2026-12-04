-- Invalidate old JWTs on password change/reset, deactivation, or role change.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
