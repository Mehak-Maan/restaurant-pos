-- Phase 5 migration: track last print attempt timestamp for durable retries across restarts.
ALTER TABLE print_jobs ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;
