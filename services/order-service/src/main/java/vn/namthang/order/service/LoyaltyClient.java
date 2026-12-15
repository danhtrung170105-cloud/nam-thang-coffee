package vn.namthang.order.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/** Gọi nội bộ sang loyalty-service khi khách checkout dùng điểm đổi giảm giá — xem ARCHITECTURE.md mục 3.1. */
@Service
public class LoyaltyClient {
  private final RestClient client;

  public record Balance(int points) {}
  public record RedeemRequest(int points, Long orderId) {}

  public LoyaltyClient(RestClient.Builder builder, @Value("${services.loyalty-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public int balanceOf(Long userId) {
    try {
      Balance b = client.get().uri("/internal/loyalty/{id}/balance", userId).retrieve().body(Balance.class);
      return b == null ? 0 : b.points();
    } catch (Exception e) {
      return 0;
    }
  }

  /** Ném lỗi 400 nguyên văn từ loyalty-service nếu không đủ điểm — GlobalExceptionHandler.upstream() sẽ chuyển tiếp message. */
  public void redeem(Long userId, int points, Long orderId) {
    client.post().uri("/internal/loyalty/{id}/redeem", userId)
        .body(new RedeemRequest(points, orderId))
        .retrieve().toBodilessEntity();
  }

  public void refundRedeemedPoints(Long userId, int points, Long orderId) {
    client.post().uri("/internal/loyalty/{id}/refund-redeem", userId)
        .body(new RedeemRequest(points, orderId))
        .retrieve().toBodilessEntity();
  }
}
