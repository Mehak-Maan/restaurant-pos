-- Track when and during which shift an order was cancelled (for Z-report refund attribution)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_shift_id INT REFERENCES shifts(id);
CREATE INDEX IF NOT EXISTS idx_orders_cancelled_shift_id ON orders (cancelled_shift_id);
