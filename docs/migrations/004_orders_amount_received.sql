-- Cash handed over by the customer, for "Cash Received" and "Change" on the receipt.
-- Only set for paid cash orders; NULL otherwise. Change is never stored: change = amount_received - total.
-- Reports do not use this column.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS amount_received NUMERIC(10,2) CHECK (amount_received >= 0);
