package vn.namthang.loyalty.api.dto;

import java.math.BigDecimal;

public class LoyaltyDtos {
  public record Balance(int points, BigDecimal redeemableDiscount) {}

  /** Dùng bởi identity-service (không cần redeemableDiscount) và order-service. */
  public record BalanceOnly(int points) {}

  public record RedeemRequest(int points, Long orderId) {}
}
