package vn.namthang.ai.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;

/** Gọi /internal/customers/{id}/... của order-service (không qua Kong, không cần JWT) để lấy
 * lịch sử mua THẬT của khách, phục vụ RecommendationService dựng gợi ý cá nhân hóa "Dành cho
 * bạn" — xem InternalRecommendationController bên order-service. */
@Service
public class OrderClient {
  private final RestClient client;

  public OrderClient(RestClient.Builder builder, @Value("${services.order-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public List<Long> recentlyPurchasedProductIds(Long customerId, int limit) {
    return client.get().uri("/internal/customers/{id}/recently-purchased-products?limit={limit}", customerId, limit)
        .retrieve().body(new ParameterizedTypeReference<List<Long>>() {});
  }

  public List<Long> allPurchasedProductIds(Long customerId) {
    return client.get().uri("/internal/customers/{id}/purchased-products", customerId)
        .retrieve().body(new ParameterizedTypeReference<List<Long>>() {});
  }
}
