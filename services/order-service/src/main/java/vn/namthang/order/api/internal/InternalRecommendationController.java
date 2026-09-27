package vn.namthang.order.api.internal;

import vn.namthang.order.service.RecommendationService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * ai-service gọi endpoint này (không qua Kong, không cần JWT — giống InternalDashboardController)
 * để lấy lịch sử mua thật của khách, phục vụ tính năng gợi ý cá nhân hóa "Dành cho bạn":
 * ai-service dựng "vector sở thích" từ embedding các sản phẩm khách đã mua rồi tìm sản phẩm
 * gần nhất về ngữ nghĩa mà khách CHƯA mua. Chỉ tin tưởng mạng nội bộ giữa các service.
 */
@RestController
@RequestMapping("/internal/customers/{customerId}")
public class InternalRecommendationController {
  private final RecommendationService recommendations;

  public InternalRecommendationController(RecommendationService recommendations) {
    this.recommendations = recommendations;
  }

  @GetMapping("/recently-purchased-products")
  public List<Long> recentlyPurchased(@PathVariable Long customerId, @RequestParam(defaultValue = "10") int limit) {
    return recommendations.recentlyPurchasedProductIds(customerId, limit);
  }

  @GetMapping("/purchased-products")
  public List<Long> allPurchased(@PathVariable Long customerId) {
    return recommendations.allPurchasedProductIds(customerId);
  }
}
