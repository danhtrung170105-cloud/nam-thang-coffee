package vn.namthang.ai.embedding;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.regex.Pattern;

/**
 * Fallback embedding CỤC BỘ, không gọi API ngoài — dùng khi chưa cấu hình VOYAGE_API_KEY,
 * để RAG vẫn chạy được khi demo offline/không có key. Kỹ thuật "hashing trick" (bag-of-words
 * băm): tách từ, băm từng từ vào 1 trong 512 "ngăn" (bucket) bằng hàm băm ổn định, cộng dồn
 * tần suất, rồi chuẩn hoá độ dài (L2 normalize) để tích vô hướng ~ cosine similarity vẫn có ý
 * nghĩa so sánh được. Đây KHÔNG phải embedding ngữ nghĩa thật (không hiểu từ đồng nghĩa) —
 * chỉ đảm bảo tính XÁC ĐỊNH (cùng text luôn ra cùng vector) và "gần" nhau về từ vựng dùng
 * chung, đủ để demo RAG hoạt động đúng luồng khi không có ngân sách gọi API embedding thật.
 */
@Component
public class LocalHashEmbeddingProvider implements EmbeddingProvider {
  private static final int DIMENSION = 512;
  private static final Pattern TOKEN_SPLIT = Pattern.compile("[^\\p{L}\\p{Nd}]+");

  @Override
  public int dimension() {
    return DIMENSION;
  }

  @Override
  public float[] embedDocument(String text) {
    return hashEmbed(text);
  }

  @Override
  public float[] embedQuery(String text) {
    return hashEmbed(text);
  }

  private float[] hashEmbed(String text) {
    float[] vector = new float[DIMENSION];
    if (text == null || text.isBlank()) return vector;
    String normalized = Normalizer.normalize(text.toLowerCase(java.util.Locale.ROOT), Normalizer.Form.NFC);
    for (String token : TOKEN_SPLIT.split(normalized)) {
      if (token.isBlank()) continue;
      int bucket = Math.floorMod(stableHash(token), DIMENSION);
      vector[bucket] += 1f;
      // Thêm 1 bucket phụ từ hash của bigram ký tự đầu+cuối để giảm va chạm (collision) giữa
      // các từ ngắn hoàn toàn khác nghĩa nhưng vô tình băm trùng ngăn.
      int bucket2 = Math.floorMod(stableHash(token + "#" + token.length()), DIMENSION);
      vector[bucket2] += 0.5f;
    }
    double norm = 0;
    for (float v : vector) norm += (double) v * v;
    norm = Math.sqrt(norm);
    if (norm > 1e-9) {
      for (int i = 0; i < DIMENSION; i++) vector[i] = (float) (vector[i] / norm);
    }
    return vector;
  }

  /** FNV-1a 32-bit — thuần Java, ổn định giữa các lần chạy/JVM khác nhau (khác String.hashCode() vốn không cam kết ổn định theo phiên bản JDK). */
  private int stableHash(String s) {
    int hash = 0x811c9dc5;
    for (int i = 0; i < s.length(); i++) {
      hash ^= s.charAt(i);
      hash *= 0x01000193;
    }
    return hash;
  }
}
