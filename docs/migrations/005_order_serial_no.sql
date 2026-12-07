-- 005: Add globally-unique serial number to orders (never resets, unlike daily order_no)
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS serial_no BIGSERIAL NOT NULL UNIQUE;

-- Backfill is handled automatically by BIGSERIAL for existing rows.
-- Ensure the sequence is ahead of any manually assigned values (idempotent).
SELECT setval(
  pg_get_serial_sequence('orders', 'serial_no'),
  COALESCE((SELECT MAX(serial_no) FROM orders), 0) + 1,
  false
);