package vn.namthang.order.api.dto;

import jakarta.validation.constraints.*;
import jakarta.validation.Valid;
import vn.namthang.order.domain.OrderType;

import java.util.List;

/** Giữ nguyên y hệt bản gốc (vn.namthang.api.dto.OrderDtos). */
public class OrderDtos {
  public record ItemRequest(@NotNull @Positive Long productId, @Min(1) int quantity,
      String size, List<String> toppings, @Size(max=30) String sugar,
      @Size(max=50) String ice, @Size(max=500) String note) {}

  public record CreateOrderRequest(
      OrderType orderType,
      String tableCode,
      String customerName,
      String customerPhone,
      String deliveryAddress,
      @NotEmpty @Valid List<@NotNull ItemRequest> items,
      String note,
      String promotionCode,
      String paymentMethod,
      Integer redeemPoints) {}

  public record UpdateOrderContactRequest(String customerName, String customerPhone, String deliveryAddress, String note) {}

  public record UpdateOrderItemsRequest(@NotEmpty @Valid List<@NotNull ItemRequest> items) {}

  public record AddItemsRequest(@NotEmpty @Valid List<@NotNull ItemRequest> items) {}

  /** Khách tại bàn gọi thêm: tìm đơn đang mở của đúng bàn rồi gộp món vào đơn đó. */
  public record AddItemsToTableRequest(@NotBlank String tableCode, @NotEmpty @Valid List<@NotNull ItemRequest> items) {}

  public record PayRequest(@NotBlank String method) {}
}
