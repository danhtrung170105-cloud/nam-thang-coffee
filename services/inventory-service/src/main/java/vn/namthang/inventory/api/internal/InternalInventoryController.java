package vn.namthang.inventory.api.internal;

import vn.namthang.inventory.api.dto.InventoryDtos.EnsureAndDeductRequest;
import vn.namthang.inventory.service.InventoryService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * order-service gọi ĐỒNG BỘ endpoint này khi chuyển đơn sang PREPARING — kết hợp
 * ensureStockAvailable() + deductForOrder() của bản gốc trong 1 lần gọi (transaction cục
 * bộ trong inventory-service). Nếu thiếu nguyên liệu, trả lỗi 400/409 và order-service sẽ
 * KHÔNG cho đơn chuyển trạng thái — giữ đúng hành vi chặn đồng bộ của bản gốc.
 */
@RestController
@RequestMapping("/internal/inventory")
public class InternalInventoryController {
  private final InventoryService inventoryService;

  public InternalInventoryController(InventoryService inventoryService) {
    this.inventoryService = inventoryService;
  }

  /** Endpoint đọc nhẹ để order-service kiểm tra/kích hoạt kho trước lúc pha chế. */
  @GetMapping("/warm")
  public Map<String, String> warm() {
    return Map.of("status", "ready");
  }

  @PostMapping("/ensure-and-deduct")
  public void ensureAndDeduct(@RequestBody EnsureAndDeductRequest body) {
    inventoryService.ensureAndDeduct(body.items());
  }

  public record LowStockCount(long count) {}

  @GetMapping("/low-stock-count")
  public LowStockCount lowStockCount() {
    return new LowStockCount(inventoryService.lowStock().size());
  }

  /**
   * MỚI (thực đơn khách tự ẩn món hết nguyên liệu): catalog-service gọi endpoint này khi
   * trả về danh sách món cho khách (available=true) để lọc thêm những món tuy nhân viên
   * chưa tắt tay nhưng tồn kho thực tế không đủ pha 1 phần. Đặt ở /internal (permitAll,
   * xem SecurityConfig) như các endpoint service-to-service khác trong dự án.
   */
  @GetMapping("/out-of-stock-products")
  public java.util.Set<Long> outOfStockProducts() {
    return inventoryService.outOfStockProductIds();
  }
}
