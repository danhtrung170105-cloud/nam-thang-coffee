#!/bin/bash
# Chạy tự động bởi image Postgres khi container khởi tạo lần đầu (thư mục data rỗng) —
# xem /docker-entrypoint-initdb.d/ trong docker-compose.microservices.yml. Tạo 6 database
# logic, mỗi service (thư mục services/*) chỉ kết nối tới đúng 1 database của mình qua
# biến môi trường DB_URL riêng — đây là "database-per-service", KHÔNG service nào JOIN
# trực tiếp qua DB của service khác (xem ARCHITECTURE.md mục 1-2).
set -e

for db in identity_db catalog_db order_db inventory_db loyalty_db ai_db; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    SELECT 'CREATE DATABASE $db' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$db')\gexec
EOSQL
done

# pgvector extension cần bật RIÊNG trong từng database dùng nó (chỉ ai_db) — ai-service tự
# chạy "CREATE EXTENSION IF NOT EXISTS vector" khi khởi động (xem schema.sql), dòng dưới đây
# chỉ là lớp bảo hiểm để extension sẵn sàng ngay cả khi ai-service chưa kịp khởi động lần đầu.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname ai_db -c "CREATE EXTENSION IF NOT EXISTS vector;"
