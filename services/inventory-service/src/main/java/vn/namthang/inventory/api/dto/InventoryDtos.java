package vn.namthang.inventory.api.dto;

import java.math.BigDecimal;
import java.util.List;

public class InventoryDtos {
  public record RecipeRequest(Long productId, Long ingredientId, BigDecimal qtyPerUnit) {}
  public record RecipeQuantityRequest(BigDecimal qtyPerUnit) {}

  public record RestockRequest(BigDecimal amount, String note) {}

  /** order-service gọi khi chuyển đơn sang PREPARING — kiểm tra + trừ kho trong 1 lần gọi đồng bộ. */
  public record OrderItemQty(Long productId, String productName, int quantity) {}
  public record EnsureAndDeductRequest(List<OrderItemQty> items) {}
}
