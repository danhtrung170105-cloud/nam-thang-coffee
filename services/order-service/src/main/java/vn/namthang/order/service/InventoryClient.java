package vn.namthang.order.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import vn.namthang.order.domain.OrderItem;

import java.util.List;

/**
 * Gọi ĐỒNG BỘ sang inventory-service khi chuyển đơn sang PREPARING — nếu thiếu nguyên
 * liệu, inventory-service trả lỗi 400 và RestClient sẽ ném HttpClientErrorException,
 * order-service KHÔNG bắt riêng (để nó rơi thẳng xuống GlobalExceptionHandler.upstream()),
 * giữ đúng hành vi "chặn chuyển trạng thái nếu thiếu kho" của bản gốc.
 */
@Service
public class InventoryClient {
  private final RestClient client;

  public record OrderItemQty(Long productId, String productName, int quantity) {}
  public record EnsureAndDeductRequest(List<OrderItemQty> items) {}
  public record LowStockCount(long count) {}

  public InventoryClient(RestClient.Builder builder,
      @Value("${services.inventory-base-url}") String baseUrl,
      @Value("${services.inventory-render-fallback-url}") String renderFallbackUrl,
      @Value("${RENDER_EXTERNAL_URL:}") String renderExternalUrl) {
    // Một số bản deploy Render cũ chưa có INVENTORY_SERVICE_URL nên rơi về localhost.
    // localhost của Order Service không phải Inventory Service, khiến hàng pha chế bị chặn
    // vĩnh viễn dù kho public vẫn đang Live. Chỉ trên Render mới dùng fallback an toàn này;
    // local/Docker vẫn giữ đúng localhost hoặc URL người chạy đã cấu hình.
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

  /**
   * Public API của kho dùng tiền tố /api, nhưng endpoint service-to-service nằm ở
   * /internal. Nếu vô tình dán URL public kèm /api vào Render, lời gọi nội bộ sẽ
   * thành /api/internal và bị lớp bảo mật trả 401. Chấp nhận cả hai cách nhập URL
   * để thao tác pha chế không bị phụ thuộc vào chi tiết đó của cấu hình.
   */
  private static String internalServiceBaseUrl(String baseUrl) {
    String normalized = baseUrl == null ? "" : baseUrl.trim();
    return normalized.replaceFirst("/api/?$", "");
  }

  public void ensureAndDeduct(List<OrderItem> items) {
    List<OrderItemQty> qtys = items.stream()
        .map(i -> new OrderItemQty(i.productId, i.productName, i.quantity))
        .toList();
    try {
      client.post().uri("/internal/inventory/ensure-and-deduct")
          .body(new EnsureAndDeductRequest(qtys))
          .retrieve().toBodilessEntity();
    } catch (HttpStatusCodeException ex) {
      // 400 từ kho là thiếu nguyên liệu và phải được chuyển nguyên văn cho pha chế.
      if (ex.getStatusCode().value() != 401 && ex.getStatusCode().value() != 403) throw ex;
      throw new IllegalStateException("Không thể kết nối dịch vụ kho nguyên liệu. Kiểm tra cấu hình INVENTORY_SERVICE_URL và JWT_SECRET của Inventory Service.");
    } catch (RestClientException ex) {
      throw new IllegalStateException("Dịch vụ kho nguyên liệu chưa phản hồi. Vui lòng thử lại sau ít phút.");
    }
  }

  /**
   * Kiểm tra kết nối kho không có tác dụng phụ. Bắt buộc dùng trước thao tác pha chế để
   * không bấm chuyển trạng thái rồi mới phát hiện Render đang đánh thức inventory-service.
   */
  public boolean isReady() {
    try {
      client.get().uri("/internal/inventory/warm").retrieve().toBodilessEntity();
      return true;
    } catch (Exception ex) {
      return false;
    }
  }

  public long lowStockCount() {
    try {
      LowStockCount r = client.get().uri("/internal/inventory/low-stock-count").retrieve().body(LowStockCount.class);
      return r == null ? 0 : r.count();
    } catch (Exception e) {
      return 0;
    }
  }
}
