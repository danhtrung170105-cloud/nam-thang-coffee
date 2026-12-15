package vn.namthang.catalog.api;

import vn.namthang.catalog.api.dto.PromotionDtos.PreviewResponse;
import vn.namthang.catalog.domain.Promotion;
import vn.namthang.catalog.kafka.CatalogEventsProducer;
import vn.namthang.catalog.repo.PromotionRepository;
import vn.namthang.catalog.service.PromotionService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * Giữ nguyên y hệt bản gốc (vn.namthang.api.PromotionController), chỉ thêm gọi
 * CatalogEventsProducer sau mỗi lần thay đổi (MỚI — đồng bộ dữ liệu khuyến mãi giữa các
 * vai trò, xem CatalogEventsProducer).
 */
@RestController
@RequestMapping("/api/promotions")
public class PromotionController {
  private final PromotionRepository repo;
  private final PromotionService service;
  private final CatalogEventsProducer events;

  public PromotionController(PromotionRepository repo, PromotionService service, CatalogEventsProducer events) {
    this.repo = repo;
    this.service = service;
    this.events = events;
  }

  @GetMapping
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public List<Promotion> all() {
    return repo.findAll();
  }

  @GetMapping("/lookup/{code}")
  public PreviewResponse preview(@PathVariable String code, @RequestParam(defaultValue = "0") BigDecimal subtotal) {
    Promotion promo = service.validate(code, subtotal);
    BigDecimal discount = service.discountFor(promo, subtotal);
    return new PreviewResponse(promo.code, promo.description, discount, subtotal.subtract(discount).max(BigDecimal.ZERO));
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Promotion create(@RequestBody Promotion body) {
    validateAmounts(body);
    body.id = null;
    body.usedCount = 0;
    Promotion saved = repo.save(body);
    events.changed("PROMOTION", saved.id);
    return saved;
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Promotion update(@PathVariable Long id, @RequestBody Promotion body) {
    validateAmounts(body);
    Promotion existing = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy khuyến mãi"));
    existing.description = body.description;
    existing.type = body.type;
    existing.value = body.value;
    existing.minOrderTotal = body.minOrderTotal;
    existing.active = body.active;
    existing.expiresAt = body.expiresAt;
    existing.usageLimit = body.usageLimit;
    Promotion saved = repo.save(existing);
    events.changed("PROMOTION", id);
    return saved;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    repo.deleteById(id);
    events.changed("PROMOTION", id);
  }

  private void validateAmounts(Promotion promotion) {
    if (promotion.value == null || promotion.value.signum() < 0
        || (promotion.minOrderTotal != null && promotion.minOrderTotal.signum() < 0)) {
      throw new IllegalArgumentException("Giá trị khuyến mãi không thể là số âm");
    }
  }
}
