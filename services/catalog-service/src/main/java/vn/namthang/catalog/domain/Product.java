package vn.namthang.catalog.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "products")
public class Product {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  public String name;

  @Column(length = 1000)
  public String description;

  /** URL ngoài, đường dẫn public hoặc data URL ảnh được quản trị viên kéo-thả vào món. */
  @Column(columnDefinition = "TEXT")
  public String imageUrl;

  @ManyToOne
  public Category category;

  public BigDecimal basePrice = BigDecimal.ZERO;
  public boolean available = true;

  // MỚI (không lưu DB — chỉ tính khi trả về danh sách hoặc 1 sản phẩm): true khi món hiện
  // tạm hết nguyên liệu theo tồn kho + công thức (InventoryClient.outOfStockProductIds()),
  // dù nhân viên chưa tắt tay (available vẫn true). Trước đây các món này bị lọc thẳng
  // khỏi kết quả /api/products?available=true nên khách tìm không thấy; giờ vẫn trả về,
  // front-end tự hiện nhãn "Hết hàng" và khoá nút đặt dựa vào cờ này.
  @Transient
  public boolean outOfStock = false;

  @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
  public List<ProductSize> sizes = new ArrayList<>();

  public Product() {}

  public Product(String name, Category category, BigDecimal basePrice, String description, String imageUrl) {
    this.name = name;
    this.category = category;
    this.basePrice = basePrice;
    this.description = description;
    this.imageUrl = imageUrl;
  }
}
