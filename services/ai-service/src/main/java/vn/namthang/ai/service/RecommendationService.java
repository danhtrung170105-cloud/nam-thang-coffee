package vn.namthang.ai.service;

import vn.namthang.ai.client.OrderClient;
import vn.namthang.ai.repo.KnowledgeChunkRepository;
import vn.namthang.ai.repo.KnowledgeChunkRepository.SearchResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Gợi ý sản phẩm dựa trên EMBEDDING NGỮ NGHĨA của menu (đã có sẵn trong knowledge_chunks nhờ
 * KnowledgeSyncService — không tốn thêm chi phí gọi API embedding). Có 2 tính năng:
 *
 *  - similarProducts: "sản phẩm tương tự" — content-based, k-nearest-neighbor thuần trên
 *    vector embedding mô tả sản phẩm (không cần lịch sử mua).
 *
 *  - forCustomer: "Dành cho bạn" — cá nhân hóa bằng cách MEAN-POOLING (lấy trung bình cộng
 *    từng chiều) embedding của các sản phẩm khách đã mua gần đây thành 1 "vector sở thích",
 *    rồi tìm sản phẩm gần vector đó nhất mà khách CHƯA mua. Đây là kỹ thuật collaborative-
 *    filtering-lite/user-profile-vector kinh điển, tự tính toán hoàn toàn (không gọi LLM).
 */
@Service
public class RecommendationService {
  private static final Logger log = LoggerFactory.getLogger(RecommendationService.class);
  private static final String SRC_PRODUCT = "PRODUCT";
  private static final int DEFAULT_LIMIT = 5;
  private static final int PROFILE_SEED_LIMIT = 10;

  private final KnowledgeChunkRepository chunks;
  private final OrderClient orders;

  public RecommendationService(KnowledgeChunkRepository chunks, OrderClient orders) {
    this.chunks = chunks;
    this.orders = orders;
  }

  public record RecommendedProduct(Long productId, double score) {}

  public List<RecommendedProduct> similarProducts(Long productId, int limit) {
    int safeLimit = limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, 20);
    String id = String.valueOf(productId);
    return chunks.findEmbedding(SRC_PRODUCT, id)
        .map(embedding -> toRecommendations(
            chunks.searchSimilarWithinType(SRC_PRODUCT, embedding, Set.of(id), safeLimit)))
        .orElseGet(List::of);
  }

  public List<RecommendedProduct> forCustomer(Long customerId, int limit) {
    int safeLimit = limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, 20);
    try {
      List<Long> recent = orders.recentlyPurchasedProductIds(customerId, PROFILE_SEED_LIMIT);
      if (recent.isEmpty()) return List.of();

      Set<String> recentIds = new LinkedHashSet<>();
      for (Long pid : recent) recentIds.add(String.valueOf(pid));
      List<float[]> embeddings = chunks.findEmbeddings(SRC_PRODUCT, recentIds);
      if (embeddings.isEmpty()) return List.of();

      float[] profileVector = meanPool(embeddings);

      List<Long> allPurchased = orders.allPurchasedProductIds(customerId);
      Set<String> excludeIds = new LinkedHashSet<>();
      for (Long pid : allPurchased) excludeIds.add(String.valueOf(pid));

      return toRecommendations(chunks.searchSimilarWithinType(SRC_PRODUCT, profileVector, excludeIds, safeLimit));
    } catch (Exception e) {
      log.warn("Không dựng được gợi ý cá nhân hóa cho khách {} (order-service có thể đang gián đoạn): {}",
          customerId, e.getMessage());
      return List.of();
    }
  }

  private float[] meanPool(List<float[]> vectors) {
    int dim = vectors.get(0).length;
    float[] sum = new float[dim];
    for (float[] v : vectors) {
      for (int i = 0; i < dim; i++) sum[i] += v[i];
    }
    for (int i = 0; i < dim; i++) sum[i] /= vectors.size();
    return sum;
  }

  private List<RecommendedProduct> toRecommendations(List<SearchResult> results) {
    List<RecommendedProduct> out = new ArrayList<>();
    for (SearchResult r : results) {
      try {
        out.add(new RecommendedProduct(Long.valueOf(r.sourceId()), r.score()));
      } catch (NumberFormatException ignored) {
        // Không xảy ra trong thực tế: source_id của PRODUCT luôn là id thật từ catalog-service.
      }
    }
    return out;
  }
}
