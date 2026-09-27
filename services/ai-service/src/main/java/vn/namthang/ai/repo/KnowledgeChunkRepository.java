package vn.namthang.ai.repo;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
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

  /** Tách chuỗi pgvector dạng text "[0.1,0.2,...]" (Postgres trả về khi ép ::text) thành float[]. */
  private float[] parseVectorLiteral(String literal) {
    String inner = literal.substring(1, literal.length() - 1);
    if (inner.isBlank()) return new float[0];
    String[] parts = inner.split(",");
    float[] result = new float[parts.length];
    for (int i = 0; i < parts.length; i++) result[i] = Float.parseFloat(parts[i]);
    return result;
  }

  /** Lấy embedding của 1 chunk cụ thể — dùng làm "câu hỏi" để tìm các chunk khác gần về ngữ nghĩa
   * (gợi ý "sản phẩm tương tự": lấy embedding của chính sản phẩm rồi tìm PRODUCT khác gần nhất). */
  public Optional<float[]> findEmbedding(String sourceType, String sourceId) {
    List<float[]> rows = jdbc.query(
        "SELECT embedding::text FROM knowledge_chunks WHERE source_type = ? AND source_id = ?",
        (rs, i) -> parseVectorLiteral(rs.getString(1)), sourceType, sourceId);
    return rows.stream().findFirst();
  }

  /** Lấy nhiều embedding cùng lúc (bỏ qua id không tồn tại) — dùng để dựng "vector sở thích" của
   * khách bằng cách gộp (mean-pooling) embedding các sản phẩm khách đã mua, xem RecommendationService. */
  public List<float[]> findEmbeddings(String sourceType, Collection<String> sourceIds) {
    if (sourceIds == null || sourceIds.isEmpty()) return List.of();
    String placeholders = String.join(",", Collections.nCopies(sourceIds.size(), "?"));
    List<Object> args = new ArrayList<>();
    args.add(sourceType);
    args.addAll(sourceIds);
    return jdbc.query(
        "SELECT embedding::text FROM knowledge_chunks WHERE source_type = ? AND source_id IN (" + placeholders + ")",
        (rs, i) -> parseVectorLiteral(rs.getString(1)), args.toArray());
  }

  /** Top-K chunk gần nhất về ngữ nghĩa với queryEmbedding, giới hạn trong 1 source_type và loại
   * trừ 1 số source_id (chính nó, hoặc các sản phẩm khách đã mua/đã ở trong kết quả khác). Đây
   * là phần "thuật toán" của tính năng gợi ý: k-nearest-neighbor trên không gian embedding, tự
   * tính bằng toán tử pgvector, không gọi ra ngoài. */
  public List<SearchResult> searchSimilarWithinType(String sourceType, float[] queryEmbedding,
      Collection<String> excludeSourceIds, int topK) {
    String vec = toVectorLiteral(queryEmbedding);
    List<Object> args = new ArrayList<>();
    StringBuilder sql = new StringBuilder("""
        SELECT source_type, source_id, content, 1 - (embedding <=> ?::vector) AS score
        FROM knowledge_chunks
        WHERE source_type = ?
        """);
    args.add(vec);
    args.add(sourceType);
    if (excludeSourceIds != null && !excludeSourceIds.isEmpty()) {
      sql.append(" AND source_id NOT IN (")
          .append(String.join(",", Collections.nCopies(excludeSourceIds.size(), "?")))
          .append(")");
      args.addAll(excludeSourceIds);
    }
    sql.append(" ORDER BY embedding <=> ?::vector LIMIT ?");
    args.add(vec);
    args.add(topK);
    return jdbc.query(sql.toString(),
        (rs, i) -> new SearchResult(rs.getString("source_type"), rs.getString("source_id"),
            rs.getString("content"), rs.getDouble("score")),
        args.toArray());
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
