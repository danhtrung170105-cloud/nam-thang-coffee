package vn.namthang.catalog.api;

import vn.namthang.catalog.domain.Category;
import vn.namthang.catalog.kafka.CatalogEventsProducer;
import vn.namthang.catalog.repo.CategoryRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * Giữ nguyên y hệt bản gốc (vn.namthang.api.CategoryController), chỉ thêm gọi
 * CatalogEventsProducer sau mỗi lần thay đổi (MỚI — đồng bộ dữ liệu, xem
 * CatalogEventsProducer).
 */
@RestController
@RequestMapping("/api/categories")
public class CategoryController {
  private final CategoryRepository repo;
  private final CatalogEventsProducer events;

  public CategoryController(CategoryRepository repo, CatalogEventsProducer events) {
    this.repo = repo;
    this.events = events;
  }

  @GetMapping
  public List<Category> all() {
    return repo.findAll().stream().sorted(Comparator.comparingInt(c -> c.sortOrder)).toList();
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Category create(@RequestBody Category body) {
    validateSortOrder(body.sortOrder);
    Category saved = repo.save(body);
    events.changed("CATEGORY", saved.id);
    return saved;
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Category update(@PathVariable Long id, @RequestBody Category body) {
    validateSortOrder(body.sortOrder);
    Category existing = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy danh mục"));
    existing.name = body.name;
    existing.sortOrder = body.sortOrder;
    Category saved = repo.save(existing);
    events.changed("CATEGORY", id);
    return saved;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    repo.deleteById(id);
    events.changed("CATEGORY", id);
  }

  private void validateSortOrder(int sortOrder) {
    if (sortOrder < 0) throw new IllegalArgumentException("Thứ tự danh mục không thể là số âm");
  }
}
