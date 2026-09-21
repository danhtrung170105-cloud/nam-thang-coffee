package vn.namthang.inventory.api.internal;

import vn.namthang.inventory.api.dto.InventoryDtos.EnsureAndDeductRequest;
import vn.namthang.inventory.api.dto.InventoryDtos.RefundRequest;
import vn.namthang.inventory.service.InventoryService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Set;

/**
 * order-service gọi ĐỒNG BỘ các endpoint này ngay khi khách "Đặt hàng"/gọi thêm món (kiểm
 * tra + khoá + trừ kho) và khi hủy đơn trước khi chế biến (hoàn kho) — kết hợp
 * ensureStockAvailable() + deductForOrder() của bản gốc trong 1 lần gọi (transaction cục
 * bộ trong inventory-service). Nếu thiếu nguyên liệu, trả lỗi 400/409 và order-service sẽ
 * KHÔNG cho tạo/gộp đơn — giữ đúng hành vi chặn đồng bộ của bản gốc, chỉ chuyển sớm hơn
 * (lúc đặt hàng thay vì lúc pha chế).
 */
@RestController
@RequestMapping("/internal/inventory")
public class InternalInventoryController {
  private final InventoryService inventoryService;

  public InternalInventoryController(InventoryService inventoryService) {
    this.inventoryService = inventoryService;
  }

  /** Endpoint đọc nhẹ để order-service kiểm tra/kích hoạt kho trước lúc đặt hàng. */
  @GetMapping("/warm")
  public Map<String, String> warm() {
    return Map.of("status", "ready");
  }

  @PostMapping("/ensure-and-deduct")
  public void ensureAndDeduct(@RequestBody EnsureAndDeductRequest body) {
    inventoryService.ensureAndDeduct(body.items(), body.orderCode());
  }

  @PostMapping("/refund")
  public void refund(@RequestBody RefundRequest body) {
    inventoryService.refund(body.items(), body.orderCode());
  }

  public record LowStockCount(long count) {}

  @GetMapping("/low-stock-count")
  public LowStockCount lowStockCount() {
    return new LowStockCount(inventoryService.lowStock().size());
  }

  /**
   * catalog-service gọi khi trả về danh sách món cho khách (available=true) để lọc thêm
   * những món tuy nhân viên chưa tắt tay nhưng tồn kho thực tế không đủ pha 1 phần. Đặt ở
   * /internal (permitAll, xem SecurityConfig) như các endpoint service-to-service khác.
   */
  @GetMapping("/out-of-stock-products")
  public Set<Long> outOfStockProducts() {
    return inventoryService.outOfStockProductIds();
  }
}
