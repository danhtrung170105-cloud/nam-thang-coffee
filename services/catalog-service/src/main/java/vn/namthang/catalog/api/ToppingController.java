package vn.namthang.catalog.api;

import vn.namthang.catalog.domain.Topping;
import vn.namthang.catalog.kafka.CatalogEventsProducer;
import vn.namthang.catalog.repo.ToppingRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.NoSuchElementException;
import java.math.BigDecimal;

/**
 * Giữ nguyên y hệt bản gốc (vn.namthang.api.ToppingController), chỉ thêm gọi
 * CatalogEventsProducer sau mỗi lần thay đổi (MỚI — đồng bộ dữ liệu, xem
 * CatalogEventsProducer).
 */
@RestController
@RequestMapping("/api/toppings")
public class ToppingController {
  private final ToppingRepository repo;
  private final CatalogEventsProducer events;

  public ToppingController(ToppingRepository repo, CatalogEventsProducer events) {
    this.repo = repo;
    this.events = events;
  }

  @GetMapping
  public List<Topping> all() {
    return repo.findAll();
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Topping create(@RequestBody Topping body) {
    validatePrice(body.price);
    Topping saved = repo.save(body);
    events.changed("TOPPING", saved.id);
    return saved;
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Topping update(@PathVariable Long id, @RequestBody Topping body) {
    validatePrice(body.price);
    Topping existing = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy topping"));
    existing.name = body.name;
    existing.price = body.price;
    existing.available = body.available;
    Topping saved = repo.save(existing);
    events.changed("TOPPING", id);
    return saved;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    repo.deleteById(id);
    events.changed("TOPPING", id);
  }

  private void validatePrice(BigDecimal price) {
    if (price == null || price.signum() < 0) {
      throw new IllegalArgumentException("Giá topping không thể là số âm");
    }
  }
}
