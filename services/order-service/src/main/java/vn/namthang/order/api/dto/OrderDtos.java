package vn.namthang.order.api.dto;

import jakarta.validation.constraints.*;
import vn.namthang.order.domain.OrderType;

import java.util.List;

/** Giữ nguyên y hệt bản gốc (vn.namthang.api.dto.OrderDtos). */
public class OrderDtos {
  public record ItemRequest(@NotNull Long productId, @Min(1) int quantity, String size, List<String> toppings) {}

  public record CreateOrderRequest(
      OrderType orderType,
      String tableCode,
      String customerName,
      String customerPhone,
      String deliveryAddress,
      @NotEmpty List<ItemRequest> items,
      String note,
      String promotionCode,
      String paymentMethod,
      Integer redeemPoints) {}

  public record AddItemsRequest(@NotEmpty List<ItemRequest> items) {}

  public record PayRequest(@NotBlank String method) {}
}
