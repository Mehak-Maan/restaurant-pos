-- Admin menu delete support: archive items referenced by past orders instead of hard-deleting.
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
