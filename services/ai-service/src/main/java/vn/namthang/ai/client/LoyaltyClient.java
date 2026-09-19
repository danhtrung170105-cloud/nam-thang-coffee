package vn.namthang.ai.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/**
 * MỚI (trợ lý AI tra điểm tích luỹ thật): gọi API NỘI BỘ (permitAll, xem
 * InternalLoyaltyController trong loyalty-service) bằng userId đã được ai-service tự xác thực
 * từ JWT của khách (JwtAuthFilter) — không cần forward token JWT sang service khác. Nếu
 * loyalty-service đang gián đoạn (ví dụ đang "ngủ" trên Render), lời gọi sẽ ném lỗi và
 * RagService sẽ trả cho khách một câu trả lời hợp lý thay vì để lộ lỗi kỹ thuật.
 */
@Service
public class LoyaltyClient {
  private final RestClient client;

  public record BalanceOnly(int points) {}

  public LoyaltyClient(RestClient.Builder builder, @Value("${services.loyalty-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public int balanceOf(Long userId) {
    BalanceOnly result = client.get().uri("/internal/loyalty/{id}/balance", userId).retrieve().body(BalanceOnly.class);
    return result == null ? 0 : result.points();
  }
}
