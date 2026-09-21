package vn.namthang.catalog.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Set;

/**
 * MỚI (thực đơn khách tự ẩn món hết nguyên liệu): gọi sang inventory-service để biết món
 * nào tồn kho không đủ pha 1 phần, dùng lọc thêm cho ProductController.all() khi trả về
 * cho khách (available=true). Nhân viên vẫn thấy đủ mọi món (không truyền available=true)
 * để còn quản lý/bật lại. Nếu gọi kho thất bại (mất mạng, Render đang ngủ...) thì BỎ QUA
 * bộ lọc này thay vì làm sập cả trang thực đơn — món vẫn hiện, tối đa chỉ quay lại đúng
 * hành vi cũ (dựa hoàn toàn vào nút bật/tắt thủ công), không tệ hơn trước khi có tính năng
 * này. Sao chép đúng cách xử lý URL/fallback của order-service.InventoryClient để nhất
 * quán giữa các service.
 */
@Service
public class InventoryClient {
  private final RestClient client;

  public InventoryClient(RestClient.Builder builder,
      @Value("${services.inventory-base-url}") String baseUrl,
      @Value("${services.inventory-render-fallback-url}") String renderFallbackUrl,
      @Value("${RENDER_EXTERNAL_URL:}") String renderExternalUrl) {
    String resolvedUrl = isLocalDefault(baseUrl) && renderExternalUrl != null && !renderExternalUrl.isBlank()
        ? renderFallbackUrl
        : baseUrl;
    this.client = builder.baseUrl(internalServiceBaseUrl(resolvedUrl)).build();
  }

  private static boolean isLocalDefault(String baseUrl) {
    if (baseUrl == null) return true;
    String normalized = baseUrl.trim().toLowerCase();
    return normalized.equals("http://localhost:8084") || normalized.equals("http://127.0.0.1:8084");
  }

  private static String internalServiceBaseUrl(String baseUrl) {
    String normalized = baseUrl == null ? "" : baseUrl.trim();
    return normalized.replaceFirst("/api/?$", "");
  }

  public Set<Long> outOfStockProductIds() {
    try {
      Long[] ids = client.get().uri("/internal/inventory/out-of-stock-products")
          .retrieve().body(Long[].class);
      return ids == null ? Set.of() : Set.of(ids);
    } catch (RestClientException | IllegalStateException ex) {
      return Set.of();
    }
  }
}
