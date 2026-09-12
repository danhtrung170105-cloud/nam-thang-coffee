package vn.namthang.ai.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import vn.namthang.ai.api.dto.DashboardDtos.DashboardResponse;

/** Gọi /internal/dashboard của order-service (không qua Kong, không cần JWT) — xem InternalDashboardController. */
@Service
public class DashboardClient {
  private final RestClient client;

  public DashboardClient(RestClient.Builder builder, @Value("${services.order-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public DashboardResponse build(int days) {
    return client.get().uri("/internal/dashboard?days={days}", days).retrieve().body(DashboardResponse.class);
  }
}
