-- Cashier cash tender: the amount handed over by the customer, saved with the
-- order so the receipt can print cash received and the change returned.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS amount_received NUMERIC(10,2);
