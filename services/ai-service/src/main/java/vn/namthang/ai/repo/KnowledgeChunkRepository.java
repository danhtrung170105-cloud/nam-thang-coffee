package vn.namthang.ai.repo;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Truy cập bảng knowledge_chunks bằng JdbcTemplate thuần (lý do xem ghi chú ở pom.xml) —
 * cột embedding kiểu pgvector cần ép kiểu tường minh "?::vector" khi ghi và toán tử "<=>"
 * (khoảng cách cosine, 0=giống hệt, 2=đối nghịch) khi tìm kiếm gần nhất.
 */
@Repository
public class KnowledgeChunkRepository {
  private final JdbcTemplate jdbc;

  public KnowledgeChunkRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public record SearchResult(String sourceType, String sourceId, String content, double score) {}

  private String toVectorLiteral(float[] embedding) {
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < embedding.length; i++) {
      if (i > 0) sb.append(',');
      sb.append(embedding[i]);
    }
    return sb.append(']').toString();
  }

  public void upsert(String sourceType, String sourceId, String content, String contentHash, float[] embedding) {
    jdbc.update("""
        INSERT INTO knowledge_chunks (source_type, source_id, content, content_hash, embedding, updated_at)
        VALUES (?, ?, ?, ?, ?::vector, now())
        ON CONFLICT (source_type, source_id)
        DO UPDATE SET content = EXCLUDED.content, content_hash = EXCLUDED.content_hash,
                       embedding = EXCLUDED.embedding, updated_at = now()
        """, sourceType, sourceId, content, contentHash, toVectorLiteral(embedding));
  }

  public Optional<String> findHash(String sourceType, String sourceId) {
    List<String> rows = jdbc.query(
        "SELECT content_hash FROM knowledge_chunks WHERE source_type = ? AND source_id = ?",
        (rs, i) -> rs.getString(1), sourceType, sourceId);
    return rows.stream().findFirst();
  }

  public Set<String> findSourceIds(String sourceType) {
    return Set.copyOf(jdbc.query(
        "SELECT source_id FROM knowledge_chunks WHERE source_type = ?",
        (rs, i) -> rs.getString(1), sourceType));
  }

  public void delete(String sourceType, String sourceId) {
    jdbc.update("DELETE FROM knowledge_chunks WHERE source_type = ? AND source_id = ?", sourceType, sourceId);
  }

  /** Top-K đoạn văn gần nhất về ngữ nghĩa với queryEmbedding — đây là bước "Retrieval" của RAG. */
  public List<SearchResult> searchSimilar(float[] queryEmbedding, int topK) {
    String vec = toVectorLiteral(queryEmbedding);
    return jdbc.query("""
        SELECT source_type, source_id, content, 1 - (embedding <=> ?::vector) AS score
        FROM knowledge_chunks
        ORDER BY embedding <=> ?::vector
        LIMIT ?
        """,
        (rs, i) -> new SearchResult(rs.getString("source_type"), rs.getString("source_id"),
            rs.getString("content"), rs.getDouble("score")),
        vec, vec, topK);
  }
}
