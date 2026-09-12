package vn.namthang.inventory.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/** Gọi nội bộ sang identity-service để lấy tên hiển thị người thực hiện nhập kho. */
@Service
public class IdentityClient {
  private final RestClient client;

  public record UserSummary(Long id, String email, String fullName, String phone, String role, boolean active) {}

  public IdentityClient(RestClient.Builder builder, @Value("${services.identity-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public UserSummary find(Long userId) {
    try {
      return client.get().uri("/internal/users/{id}", userId).retrieve().body(UserSummary.class);
    } catch (Exception e) {
      return null;
    }
  }
}
