-- Tự chạy khi khởi động (spring.sql.init.mode=always) vì ai-service dùng JdbcTemplate
-- thuần, không có Hibernate ddl-auto. IF NOT EXISTS để an toàn khi restart nhiều lần.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id BIGSERIAL PRIMARY KEY,
  source_type VARCHAR(32) NOT NULL,
  source_id VARCHAR(64) NOT NULL,
  content TEXT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  embedding vector(512) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id)
);

-- ivfflat cần ANALYZE sau khi có dữ liệu để chọn kế hoạch truy vấn tối ưu; tạo sẵn index
-- ngay cả khi bảng rỗng vẫn hợp lệ, Postgres tự dùng seq scan cho tới khi đủ dữ liệu.
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding
  ON knowledge_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
