package vn.namthang.ai.embedding;

import org.springframework.stereotype.Service;

/**
 * Facade duy nhất mà phần còn lại của service dùng để lấy embedding — tự chọn Voyage AI nếu
 * đã cấu hình VOYAGE_API_KEY, ngược lại rơi xuống LocalHashEmbeddingProvider. Cả 2 provider
 * PHẢI cùng số chiều (512, khớp cột vector(512) trong schema.sql) để có thể so sánh cosine
 * lẫn nhau trong cùng 1 bảng — nếu đổi provider giữa các lần chạy, nên xoá bảng knowledge_chunks
 * và để KnowledgeSyncService tự build lại từ đầu (embedding từ 2 nguồn khác nhau không so
 * sánh chéo được về mặt ý nghĩa dù cùng số chiều).
 */
@Service
public class EmbeddingService {
  private final VoyageEmbeddingProvider voyage;
  private final LocalHashEmbeddingProvider local;

  public EmbeddingService(VoyageEmbeddingProvider voyage, LocalHashEmbeddingProvider local) {
    this.voyage = voyage;
    this.local = local;
  }

  public int dimension() {
    return local.dimension();
  }

  public boolean usingVoyage() {
    return voyage.isConfigured();
  }

  public float[] embedDocument(String text) {
    if (voyage.isConfigured()) {
      float[] v = voyage.embedDocument(text);
      if (v != null) return v;
    }
    return local.embedDocument(text);
  }

  public float[] embedQuery(String text) {
    if (voyage.isConfigured()) {
      float[] v = voyage.embedQuery(text);
      if (v != null) return v;
    }
    return local.embedQuery(text);
  }
}
