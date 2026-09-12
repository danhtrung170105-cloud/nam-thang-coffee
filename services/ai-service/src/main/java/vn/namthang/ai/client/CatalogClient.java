package vn.namthang.ai.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Đọc menu/khuyến mãi thật từ catalog-service để KnowledgeSyncService build knowledge_chunks (RAG). */
@Service
public class CatalogClient {
  private final RestClient client;

  public record CategoryInfo(Long id, String name) {}
  public record ProductInfo(Long id, String name, String description, BigDecimal basePrice, boolean available, CategoryInfo category) {}
  public record PromotionInfo(Long id, String code, String description, String type, BigDecimal value, BigDecimal minOrderTotal, Instant expiresAt) {}

  public CatalogClient(RestClient.Builder builder, @Value("${services.catalog-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public List<ProductInfo> allProducts() {
    return client.get().uri("/internal/products").retrieve().body(new org.springframework.core.ParameterizedTypeReference<List<ProductInfo>>() {});
  }

  public List<PromotionInfo> activePromotions() {
    return client.get().uri("/internal/promotions").retrieve().body(new org.springframework.core.ParameterizedTypeReference<List<PromotionInfo>>() {});
  }
}
