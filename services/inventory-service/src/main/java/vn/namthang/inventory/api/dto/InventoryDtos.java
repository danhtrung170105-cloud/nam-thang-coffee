package vn.namthang.inventory.api.dto;

import java.math.BigDecimal;
import java.util.List;

public class InventoryDtos {
  public record RecipeRequest(Long productId, Long ingredientId, BigDecimal qtyPerUnit) {}
  public record RecipeQuantityRequest(BigDecimal qtyPerUnit) {}

  public record RestockRequest(BigDecimal amount, String note) {}

  /**
   * MỚI (điều chỉnh kho có lý do, xem InventoryController.updateIngredient()): dùng cho
   * kiểm kê/hao hụt/hư hỏng thay vì PATCH thẳng Ingredient không lưu vết. "reason" bắt
   * buộc khi "stock" thay đổi so với tồn hiện tại — ghi lại thành StockMovement để truy
   * vết được ai chỉnh, chỉnh bao nhiêu, vì sao.
   */
  public record UpdateIngredientRequest(String name, String unit, BigDecimal stock, BigDecimal reorderLevel, String reason) {}

  /**
   * order-service gọi khi khách "Đặt hàng"/gọi thêm món — kiểm tra + trừ kho trong 1 lần
   * gọi đồng bộ. "orderCode" chỉ để ghi chú lịch sử kho (StockMovement), không ảnh hưởng
   * logic trừ.
   */
  public record OrderItemQty(Long productId, String productName, int quantity, String toppings) {}
  public record EnsureAndDeductRequest(List<OrderItemQty> items, String orderCode) {}

  /** MỚI (hoàn kho khi hủy đơn trước khi chế biến — xem OrderService.transition()/cancelUnpaidOnlineOrder()). */
  public record RefundRequest(List<OrderItemQty> items, String orderCode) {}
}
