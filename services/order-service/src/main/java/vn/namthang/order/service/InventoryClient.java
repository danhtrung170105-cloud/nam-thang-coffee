package vn.namthang.order.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import vn.namthang.order.domain.OrderItem;

import java.util.List;

/**
 * Gọi ĐỒNG BỘ sang inventory-service ngay khi khách "Đặt hàng"/gọi thêm món — nếu thiếu
 * nguyên liệu, inventory-service trả lỗi 400 và RestClient sẽ ném HttpClientErrorException,
 * order-service KHÔNG bắt riêng (để nó rơi thẳng xuống GlobalExceptionHandler.upstream()),
 * giữ đúng hành vi "chặn nếu thiếu kho" của bản gốc — chỉ chuyển thời điểm chặn từ lúc pha
 * chế sang lúc đặt hàng (xem OrderService.appendItems()/create()/addItems()), theo đúng quy
 * trình quản lý nguyên liệu: phải kiểm tra lại tồn kho ngay lúc khách bấm Đặt hàng, không
 * đợi tới lúc pha chế mới biết thiếu.
 */
@Service
public class InventoryClient {
  private final RestClient client;

  public record OrderItemQty(Long productId, String productName, int quantity, String toppings) {}
  public record EnsureAndDeductRequest(List<OrderItemQty> items, String orderCode) {}
  public record RefundRequest(List<OrderItemQty> items, String orderCode) {}
  public record LowStockCount(long count) {}

  public InventoryClient(RestClient.Builder builder,
      @Value("${services.inventory-base-url}") String baseUrl,
      @Value("${services.inventory-render-fallback-url}") String renderFallbackUrl,
      @Value("${RENDER_EXTERNAL_URL:}") String renderExternalUrl) {
    // Một số bản deploy Render cũ chưa có INVENTORY_SERVICE_URL nên rơi về localhost.
    // localhost của Order Service không phải Inventory Service, khiến việc đặt hàng bị chặn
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
   * để việc đặt hàng không bị phụ thuộc vào chi tiết đó của cấu hình.
   */
  private static String internalServiceBaseUrl(String baseUrl) {
    String normalized = baseUrl == null ? "" : baseUrl.trim();
    return normalized.replaceFirst("/api/?$", "");
  }

  public void ensureAndDeduct(List<OrderItem> items, String orderCode) {
    if (items == null || items.isEmpty()) return;
    List<OrderItemQty> qtys = items.stream()
        .map(i -> new OrderItemQty(i.productId, i.productName, i.quantity, i.toppings))
        .toList();
    try {
      client.post().uri("/internal/inventory/ensure-and-deduct")
          .body(new EnsureAndDeductRequest(qtys, orderCode))
          .retrieve().toBodilessEntity();
    } catch (HttpStatusCodeException ex) {
      // 400 từ kho là thiếu nguyên liệu và phải được chuyển nguyên văn cho khách/nhân viên.
      if (ex.getStatusCode().value() != 401 && ex.getStatusCode().value() != 403) throw ex;
      throw new IllegalStateException("Không thể kết nối dịch vụ kho nguyên liệu. Kiểm tra cấu hình INVENTORY_SERVICE_URL và JWT_SECRET của Inventory Service.");
    } catch (RestClientException ex) {
      throw new IllegalStateException("Dịch vụ kho nguyên liệu chưa phản hồi. Vui lòng thử lại sau ít phút.");
    }
  }

  /**
   * MỚI (hoàn kho khi hủy đơn trước khi chế biến): chỉ được gọi khi các món thuộc "items"
   * chắc chắn chưa từng chuyển sang PREPARING — xem OrderService. Lỗi ở bước hoàn kho
   * KHÔNG được chặn việc hủy đơn (khách/nhân viên vẫn cần hủy được đơn), nên bắt lỗi và bỏ
   * qua thay vì ném lại — chấp nhận đánh đổi (kho có thể lệch nhẹ nếu kho đang lỗi) để ưu
   * tiên luồng hủy đơn luôn thành công, tương tự tinh thần "fail open" đã dùng cho việc lọc
   * thực đơn hết hàng (xem catalog-service.InventoryClient).
   */
  public void refund(List<OrderItem> items, String orderCode) {
    if (items == null || items.isEmpty()) return;
    List<OrderItemQty> qtys = items.stream()
        .map(i -> new OrderItemQty(i.productId, i.productName, i.quantity, i.toppings))
        .toList();
    try {
      client.post().uri("/internal/inventory/refund")
          .body(new RefundRequest(qtys, orderCode))
          .retrieve().toBodilessEntity();
    } catch (Exception ex) {
      // Không rethrow — xem javadoc phía trên.
    }
  }

  /**
   * Kiểm tra kết nối kho không có tác dụng phụ. Bắt buộc dùng trước thao tác đặt hàng để
   * không tạo đơn rồi mới phát hiện Render đang đánh thức inventory-service.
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
