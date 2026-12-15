package vn.namthang.catalog.api.dto;

import java.math.BigDecimal;

public class PromotionDtos {
  public record PreviewResponse(String code, String description, BigDecimal discount, BigDecimal total) {}

  /** Dùng cho order-service gọi nội bộ khi áp mã lúc tạo đơn. */
  public record ValidateRequest(String code, BigDecimal subtotal) {}

  public record ValidateResponse(Long promotionId, String code, String description, BigDecimal discount,
      BigDecimal newTotal, String type, BigDecimal value) {}
}
