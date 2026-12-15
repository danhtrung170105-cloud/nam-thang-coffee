package vn.namthang.ai.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

/** Đọc số phần tối đa còn pha được từ inventory-service; chỉ đọc, không giữ hay trừ kho. */
@Service
public class InventoryClient {
  private final RestClient client;

  public InventoryClient(RestClient.Builder builder, @Value("${services.inventory-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public Map<Long, Integer> maxSellableQuantities() {
    Map<Long, Integer> quantities = client.get().uri("/api/inventory/max-sellable-quantities")
        .retrieve().body(new ParameterizedTypeReference<Map<Long, Integer>>() {});
    return quantities == null ? Map.of() : quantities;
  }
}
