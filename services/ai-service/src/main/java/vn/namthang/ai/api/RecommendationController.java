package vn.namthang.ai.api;

import vn.namthang.ai.security.CurrentUser;
import vn.namthang.ai.service.RecommendationService;
import vn.namthang.ai.service.RecommendationService.RecommendedProduct;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * "similar/{productId}" công khai (xem SecurityConfig) — dùng cho trang chi tiết sản phẩm,
 * ai xem cũng thấy được, giống thông tin menu. "for-me" yêu cầu đăng nhập (không nằm trong
 * danh sách permitAll nên Spring Security tự chặn 401 trước khi vào tới đây) — dùng cho mục
 * "Dành cho bạn" ở trang chủ/menu.
 */
@RestController
@RequestMapping("/api/ai/recommendations")
public class RecommendationController {
  private final RecommendationService recommendations;

  public RecommendationController(RecommendationService recommendations) {
    this.recommendations = recommendations;
  }

  @GetMapping("/similar/{productId}")
  public List<RecommendedProduct> similar(@PathVariable Long productId, @RequestParam(defaultValue = "5") int limit) {
    return recommendations.similarProducts(productId, limit);
  }

  @GetMapping("/for-me")
  public List<RecommendedProduct> forMe(@AuthenticationPrincipal CurrentUser principal,
      @RequestParam(defaultValue = "5") int limit) {
    return recommendations.forCustomer(principal.id(), limit);
  }
}
