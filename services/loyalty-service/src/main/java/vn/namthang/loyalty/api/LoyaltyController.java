package vn.namthang.loyalty.api;

import vn.namthang.loyalty.api.dto.LoyaltyDtos.Balance;
import vn.namthang.loyalty.domain.LoyaltyTransaction;
import vn.namthang.loyalty.exception.ApiException;
import vn.namthang.loyalty.repo.LoyaltyTransactionRepository;
import vn.namthang.loyalty.security.CurrentUser;
import vn.namthang.loyalty.service.LoyaltyService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Tương đương bản gốc (vn.namthang.api.LoyaltyController) — path/JSON contract giữ nguyên. */
@RestController
@RequestMapping("/api/loyalty")
public class LoyaltyController {
  private final LoyaltyTransactionRepository transactions;
  private final LoyaltyService service;

  public LoyaltyController(LoyaltyTransactionRepository transactions, LoyaltyService service) {
    this.transactions = transactions;
    this.service = service;
  }

  @GetMapping("/me")
  public Balance me(@AuthenticationPrincipal CurrentUser principal) {
    Long userId = requireUser(principal);
    int points = service.balanceOf(userId);
    return new Balance(points, service.discountForPoints(points));
  }

  @GetMapping("/me/history")
  public List<LoyaltyTransaction> history(@AuthenticationPrincipal CurrentUser principal) {
    Long userId = requireUser(principal);
    return transactions.findByUserIdOrderByCreatedAtDesc(userId);
  }

  @PostMapping("/me/redeem")
  public Balance redeem(@AuthenticationPrincipal CurrentUser principal, @RequestParam int points) {
    Long userId = requireUser(principal);
    service.redeem(userId, points, null);
    int newPoints = service.balanceOf(userId);
    return new Balance(newPoints, service.discountForPoints(newPoints));
  }

  private Long requireUser(CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    return principal.id();
  }
}
