package vn.namthang.catalog.api.internal;

import vn.namthang.catalog.api.dto.PromotionDtos.ValidateRequest;
import vn.namthang.catalog.api.dto.PromotionDtos.ValidateResponse;
import vn.namthang.catalog.domain.Product;
import vn.namthang.catalog.domain.ProductSize;
import vn.namthang.catalog.domain.Promotion;
import vn.namthang.catalog.domain.Topping;
import vn.namthang.catalog.repo.ProductRepository;
import vn.namthang.catalog.repo.ProductSizeRepository;
import vn.namthang.catalog.repo.PromotionRepository;
import vn.namthang.catalog.repo.ToppingRepository;
import vn.namthang.catalog.service.PromotionService;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * API nội bộ dùng bởi order-service (lấy giá món/áp mã khi tạo đơn) và ai-service (đồng
 * bộ dữ liệu menu để build vector index cho RAG) — xem ARCHITECTURE.md mục 3.1. Không đi
 * qua Kong, không yêu cầu JWT khách.
 */
@RestController
@RequestMapping("/internal")
public class InternalCatalogController {
  private final ProductRepository products;
  private final ProductSizeRepository sizes;
  private final ToppingRepository toppings;
  private final PromotionRepository promotions;
  private final PromotionService promotionService;

  public InternalCatalogController(ProductRepository products, ProductSizeRepository sizes,
      ToppingRepository toppings, PromotionRepository promotions, PromotionService promotionService) {
    this.products = products;
    this.sizes = sizes;
    this.toppings = toppings;
    this.promotions = promotions;
    this.promotionService = promotionService;
  }

  @GetMapping("/products")
  public List<Product> allProducts() {
    return products.findAll();
  }

  @GetMapping("/products/{id}")
  public Product product(@PathVariable Long id) {
    return products.findById(id).orElseThrow(() -> new NoSuchElementException("Không có sản phẩm"));
  }

  /**
   * Lấy nhiều sản phẩm cùng lúc theo danh sách id (vd "1,2,3") — order-service dùng khi
   * tạo/sửa đơn để tránh gọi /products/{id} lặp lại cho từng dòng món (xem CatalogClient.
   * getProducts). findAllById phát ra 1 câu SQL "WHERE id IN (...)" duy nhất.
   */
  @GetMapping("/products/batch")
  public List<Product> productsBatch(@RequestParam String ids) {
    List<Long> idList = Arrays.stream(ids.split(","))
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .map(Long::parseLong)
        .toList();
    if (idList.isEmpty()) return List.of();
    return products.findAllById(idList);
  }

  @GetMapping("/products/{id}/sizes")
  public List<ProductSize> productSizes(@PathVariable Long id) {
    return sizes.findByProductId(id);
  }

  @GetMapping("/toppings")
  public List<Topping> allToppings() {
    return toppings.findAll();
  }

  /** ai-service gọi để đồng bộ knowledge base RAG (chỉ lấy KM còn hiệu lực để không "chào mời" mã đã hết hạn/hết lượt). */
  @GetMapping("/promotions")
  public List<Promotion> activePromotions() {
    return promotions.findAll().stream()
        .filter(p -> p.active)
        .filter(p -> p.expiresAt == null || p.expiresAt.isAfter(java.time.Instant.now()))
        .filter(p -> p.usageLimit == null || p.usedCount < p.usageLimit)
        .toList();
  }

  @PostMapping("/promotions/validate")
  public ValidateResponse validatePromotion(@RequestBody ValidateRequest body) {
    Promotion promo = promotionService.validate(body.code(), body.subtotal());
    BigDecimal discount = promotionService.discountFor(promo, body.subtotal());
    return new ValidateResponse(promo.id, promo.code, promo.description, discount,
        body.subtotal().subtract(discount).max(BigDecimal.ZERO), promo.type.name(), promo.value);
  }

  @GetMapping("/promotions/{id}")
  public Promotion promotionPolicy(@PathVariable Long id) {
    return promotions.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy khuyến mãi"));
  }

  @PostMapping("/promotions/{id}/mark-used")
  public void markUsed(@PathVariable Long id) {
    Promotion promo = promotions.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy khuyến mãi"));
    promotionService.markUsed(promo);
  }
}
