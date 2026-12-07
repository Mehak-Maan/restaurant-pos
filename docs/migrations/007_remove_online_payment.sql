-- 006: Remove 'online' payment method (keep cash/card only)
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('cash', 'card'));

-- Convert any existing 'online' rows to 'card' (best-effort)
UPDATE orders SET payment_method = 'card' WHERE payment_method = 'online';