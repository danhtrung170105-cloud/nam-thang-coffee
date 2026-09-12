package vn.namthang.order.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/** Gọi nội bộ sang identity-service — dùng cho dashboard (đếm số khách hàng). */
@Service
public class IdentityClient {
  private final RestClient client;

  public record CountResponse(long count) {}

  public IdentityClient(RestClient.Builder builder, @Value("${services.identity-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public long countByRole(String role) {
    try {
      CountResponse r = client.get().uri("/internal/users/count?role={role}", role).retrieve().body(CountResponse.class);
      return r == null ? 0 : r.count();
    } catch (Exception e) {
      return 0;
    }
  }
}
