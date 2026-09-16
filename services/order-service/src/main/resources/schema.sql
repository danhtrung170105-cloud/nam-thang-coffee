-- Safe for existing databases and for a new empty database (where Hibernate
-- creates the table after this script runs). PostgreSQL backfills existing rows
-- from the DEFAULT before enforcing NOT NULL.
ALTER TABLE IF EXISTS table_reservations
    ADD COLUMN IF NOT EXISTS arrival_attention_sent BOOLEAN DEFAULT FALSE NOT NULL;
