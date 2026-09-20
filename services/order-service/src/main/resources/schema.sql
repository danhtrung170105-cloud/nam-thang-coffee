-- Safe for existing databases and for a new empty database (where Hibernate
-- creates the table after this script runs). PostgreSQL backfills existing rows
-- from the DEFAULT before enforcing NOT NULL.
ALTER TABLE IF EXISTS table_reservations
    ADD COLUMN IF NOT EXISTS arrival_attention_sent BOOLEAN DEFAULT FALSE NOT NULL;

-- Bản database cũ được tạo trước khi trạng thái CLEANING xuất hiện nên constraint enum
-- của PostgreSQL chưa có giá trị này. Dùng các câu ALTER độc lập: Spring SQL initializer
-- tách theo dấu ';', vì vậy không thể chạy block PostgreSQL DO $$ ... $$ ở đây.
ALTER TABLE IF EXISTS dining_tables
    DROP CONSTRAINT IF EXISTS dining_tables_status_check;

ALTER TABLE IF EXISTS dining_tables
    ADD CONSTRAINT dining_tables_status_check
    CHECK (status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'PAYMENT_PENDING', 'CLEANING', 'UNAVAILABLE'));
