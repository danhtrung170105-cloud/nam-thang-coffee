package vn.namthang.order.api;

import vn.namthang.order.service.RecommendationService;
import vn.namthang.order.service.RecommendationService.FrequentlyBoughtItem;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Endpoint công khai (xem SecurityConfig: GET được permitAll) cho trang chi tiết sản phẩm
 * hiển thị "Thường được mua kèm" — không cần đăng nhập, giống thông tin menu công khai khác.
 */
@RestController
@RequestMapping("/api/orders/products")
public class RecommendationController {
  private final RecommendationService recommendations;

  public RecommendationController(RecommendationService recommendations) {
    this.recommendations = recommendations;
  }

  @GetMapping("/{productId}/frequently-bought-with")
  public List<FrequentlyBoughtItem> frequentlyBoughtWith(@PathVariable Long productId,
      @RequestParam(defaultValue = "5") int limit) {
    return recommendations.frequentlyBoughtWith(productId, limit);
  }
}
