package vn.namthang.order.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Công thức thuần tuý (không trạng thái) tính số tiền giảm giá từ số điểm muốn đổi — LẶP
 * LẠI có chủ đích từ loyalty-service.LoyaltyService.discountForPoints() (và từ
 * frontend/src/lib/format.js: POINTS_PER_DISCOUNT_UNIT=100, DISCOUNT_PER_100_POINTS=
 * 10000đ). Vì đây chỉ là phép tính số học đơn thuần không đụng dữ liệu, order-service
 * tính tại chỗ để tránh 1 lượt gọi mạng chỉ để "xem thử giảm bao nhiêu tiền" trước khi
 * quyết định có đủ điểm hay không — số điểm THẬT (có đủ hay không, và trừ điểm) vẫn do
 * loyalty-service quyết định qua LoyaltyClient.redeem() (nguồn sự thật duy nhất).
 * Nếu bạn đổi công thức ở loyalty-service, PHẢI đổi y hệt ở đây.
 */
public final class LoyaltyMath {
  public static final int POINTS_PER_DISCOUNT_UNIT = 100;
  public static final BigDecimal DISCOUNT_PER_100_POINTS = BigDecimal.valueOf(10_000);

  private LoyaltyMath() {}

  public static BigDecimal discountForPoints(int points) {
    return DISCOUNT_PER_100_POINTS
        .multiply(BigDecimal.valueOf(points))
        .divide(BigDecimal.valueOf(POINTS_PER_DISCOUNT_UNIT), 0, RoundingMode.DOWN);
  }
}
