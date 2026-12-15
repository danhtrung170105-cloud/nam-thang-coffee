package vn.namthang.loyalty.api.internal;

import vn.namthang.loyalty.api.dto.LoyaltyDtos.BalanceOnly;
import vn.namthang.loyalty.api.dto.LoyaltyDtos.RedeemRequest;
import vn.namthang.loyalty.service.LoyaltyService;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * API nội bộ dùng bởi identity-service (điểm trong AuthResponse) và order-service (kiểm
 * tra + đổi điểm lúc checkout) — xem ARCHITECTURE.md mục 3.1.
 */
@RestController
@RequestMapping("/internal/loyalty")
public class InternalLoyaltyController {
  private final LoyaltyService service;

  public InternalLoyaltyController(LoyaltyService service) {
    this.service = service;
  }

  @GetMapping("/{userId}/balance")
  public BalanceOnly balance(@PathVariable Long userId) {
    return new BalanceOnly(service.balanceOf(userId));
  }

  @GetMapping("/balances")
  public Map<String, Integer> balances(@RequestParam List<Long> userIds) {
    Map<String, Integer> result = new LinkedHashMap<>();
    for (Long id : userIds) result.put(String.valueOf(id), service.balanceOf(id));
    return result;
  }

  /** order-service gọi khi khách checkout dùng điểm đổi giảm giá — trả lỗi 400 nếu không đủ điểm. */
  @PostMapping("/{userId}/redeem")
  public BalanceOnly redeem(@PathVariable Long userId, @RequestBody RedeemRequest body) {
    service.redeem(userId, body.points(), body.orderId());
    return new BalanceOnly(service.balanceOf(userId));
  }

  /** order-service gọi khi đơn dùng điểm bị hủy trước khi hoàn tất. */
  @PostMapping("/{userId}/refund-redeem")
  public BalanceOnly refundRedeem(@PathVariable Long userId, @RequestBody RedeemRequest body) {
    service.refundRedeemedPoints(userId, body.points(), body.orderId());
    return new BalanceOnly(service.balanceOf(userId));
  }
}
