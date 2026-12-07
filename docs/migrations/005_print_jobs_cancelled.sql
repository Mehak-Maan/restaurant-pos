-- Order cancel improvements: allow 'cancelled' print_jobs status and distinguish 'order' vs 'cancel' jobs.
DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'print_jobs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE print_jobs DROP CONSTRAINT %I', c_name);
  END LOOP;
END $$;

ALTER TABLE print_jobs
  ADD CONSTRAINT print_jobs_status_check
  CHECK (status IN ('pending', 'printing', 'printed', 'failed', 'cancelled'));

ALTER TABLE print_jobs
  ADD COLUMN IF NOT EXISTS job_type TEXT NOT NULL DEFAULT 'order'
  CHECK (job_type IN ('order', 'cancel'));
