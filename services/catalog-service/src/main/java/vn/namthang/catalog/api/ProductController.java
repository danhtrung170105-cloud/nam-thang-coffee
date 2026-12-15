package vn.namthang.catalog.api;

import vn.namthang.catalog.api.dto.ProductDtos.ProductRequest;
import vn.namthang.catalog.api.dto.ProductDtos.SizeRequest;
import vn.namthang.catalog.domain.Category;
import vn.namthang.catalog.domain.Product;
import vn.namthang.catalog.domain.ProductSize;
import vn.namthang.catalog.kafka.CatalogEventsProducer;
import vn.namthang.catalog.repo.CategoryRepository;
import vn.namthang.catalog.repo.ProductRepository;
import vn.namthang.catalog.repo.ProductSizeRepository;
import vn.namthang.catalog.service.InventoryClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;

/**
 * Giữ nguyên y hệt bản gốc (vn.namthang.api.ProductController), chỉ thêm gọi
 * CatalogEventsProducer sau mỗi lần thay đổi (MỚI — đồng bộ dữ liệu thực đơn giữa các vai
 * trò, xem CatalogEventsProducer) để trang Menu của khách và các trang Quản lý ở phiên
 * khác tự làm mới.
 */
@RestController
@RequestMapping("/api/products")
public class ProductController {
  private final ProductRepository repo;
  private final ProductSizeRepository sizeRepo;
  private final CategoryRepository categoryRepo;
  private final CatalogEventsProducer events;
  private final InventoryClient inventory;

  public ProductController(ProductRepository repo, ProductSizeRepository sizeRepo, CategoryRepository categoryRepo,
      CatalogEventsProducer events, InventoryClient inventory) {
    this.repo = repo;
    this.sizeRepo = sizeRepo;
    this.categoryRepo = categoryRepo;
    this.events = events;
    this.inventory = inventory;
  }

  @GetMapping
  public List<Product> all(
      @RequestParam(required = false) Long categoryId,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) Boolean available) {
    // MỚI (đổi lại theo yêu cầu — trước đây lọc hẳn khỏi kết quả khiến khách tìm món quen
    // thuộc không thấy, tưởng quán không bán): khi trả thực đơn cho khách (available=true),
    // KHÔNG ẩn những món tuy nhân viên chưa tắt tay (p.available vẫn true) nhưng tồn kho
    // hiện không đủ pha 1 phần theo công thức — xem InventoryClient. Chỉ đánh dấu
    // Product.outOfStock=true để front-end tự hiện nhãn "Hết hàng" và khoá nút đặt, món
    // vẫn nằm trong thực đơn/kết quả tìm kiếm như bình thường. Các lời gọi không truyền
    // available=true (trang quản lý) không tính cờ này, nhân viên luôn thấy đủ mọi món.
    Set<Long> outOfStock = Boolean.TRUE.equals(available) ? inventory.outOfStockProductIds() : Set.of();
    List<Product> result = repo.findAllBy().stream()
        .filter(p -> categoryId == null || (p.category != null && p.category.id.equals(categoryId)))
        .filter(p -> available == null || p.available == available)
        .filter(p -> q == null || q.isBlank()
            || p.name.toLowerCase().contains(q.toLowerCase())
            || (p.description != null && p.description.toLowerCase().contains(q.toLowerCase())))
        .toList();
    result.forEach(p -> p.outOfStock = outOfStock.contains(p.id));
    return result;
  }

  @GetMapping("/{id}")
  public Product one(@PathVariable Long id) {
    Product product = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy sản phẩm"));
    // Khách có thể vào thẳng trang chi tiết bằng link cũ/đánh dấu trang, không nhất
    // thiết qua danh sách — tính lại cờ outOfStock ở đây để trạng thái luôn đúng.
    product.outOfStock = inventory.outOfStockProductIds().contains(id);
    return product;
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Product create(@RequestBody ProductRequest body) {
    Product product = new Product();
    applyRequest(product, body);
    repo.save(product);
    saveSizes(product, body.sizes());
    events.changed("PRODUCT", product.id);
    return repo.findById(product.id).orElseThrow();
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Product update(@PathVariable Long id, @RequestBody ProductRequest body) {
    Product product = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy sản phẩm"));
    applyRequest(product, body);
    repo.save(product);
    if (body.sizes() != null) {
      sizeRepo.deleteAll(sizeRepo.findByProductId(id));
      saveSizes(product, body.sizes());
    }
    events.changed("PRODUCT", id);
    return repo.findById(id).orElseThrow();
  }

  @PatchMapping("/{id}/availability")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER','BARISTA','CASHIER')")
  public Product setAvailability(@PathVariable Long id, @RequestParam boolean available) {
    Product product = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy sản phẩm"));
    product.available = available;
    Product saved = repo.save(product);
    events.changed("PRODUCT", id);
    return saved;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    repo.deleteById(id);
    events.changed("PRODUCT", id);
  }

  private void applyRequest(Product product, ProductRequest body) {
    if (body.basePrice() == null || body.basePrice().signum() < 0) {
      throw new IllegalArgumentException("Giá bán không thể là số âm");
    }
    product.name = body.name();
    product.description = body.description();
    product.imageUrl = body.imageUrl();
    product.basePrice = body.basePrice();
    product.available = body.available();
    if (body.categoryId() != null) {
      Category category = categoryRepo.findById(body.categoryId())
          .orElseThrow(() -> new NoSuchElementException("Không tìm thấy danh mục"));
      product.category = category;
    }
  }

  private void saveSizes(Product product, List<SizeRequest> sizes) {
    if (sizes == null) return;
    for (SizeRequest s : sizes) {
      BigDecimal priceDelta = s.priceDelta() == null ? BigDecimal.ZERO : s.priceDelta();
      if (priceDelta.signum() < 0) {
        throw new IllegalArgumentException("Phụ thu của size không thể là số âm");
      }
      sizeRepo.save(new ProductSize(product, s.label(), priceDelta, s.isDefault()));
    }
  }
}
