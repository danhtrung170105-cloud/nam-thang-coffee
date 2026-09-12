package vn.namthang.identity.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Gọi nội bộ sang loyalty-service để lấy điểm tích luỹ — vì trường loyaltyPoints không
 * còn nằm trên entity User trong service này nữa (xem ARCHITECTURE.md mục 2). Lỗi mạng/
 * timeout không được làm sập đăng nhập — trả về 0 điểm và log, giống tinh thần "đăng nhập
 * luôn phải hoạt động" của hệ thống gốc.
 */
@Service
public class LoyaltyClient {
  private final RestClient client;

  public record Balance(int points) {}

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

  /** Lấy điểm hàng loạt cho danh sách userId (dùng khi liệt kê khách hàng) — key là userId dạng String. */
  @SuppressWarnings("unchecked")
  public Map<String, Integer> balancesOf(List<Long> userIds) {
    if (userIds.isEmpty()) return Map.of();
    try {
      String ids = userIds.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse("");
      Map<String, Integer> result = client.get().uri("/internal/loyalty/balances?userIds={ids}", ids)
          .retrieve().body(Map.class);
      return result == null ? Map.of() : result;
    } catch (Exception e) {
      return Map.of();
    }
  }
}
