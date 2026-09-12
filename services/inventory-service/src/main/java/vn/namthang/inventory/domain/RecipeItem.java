package vn.namthang.inventory.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

/**
 * Công thức (BOM): 1 sản phẩm bán ra tiêu tốn qtyPerUnit của 1 nguyên liệu.
 * KHÁC bản gốc: "product" không còn là @ManyToOne (Product nay thuộc catalog-service,
 * không thể JOIN qua DB khác) — thay bằng "productId" (Long) trần. Frontend không đọc
 * "recipe.product.*" ở đâu cả (chỉ dùng recipe.ingredient.*), nên đổi này không ảnh
 * hưởng UI — đã kiểm tra kỹ InventoryManagement.jsx trước khi đổi.
 */
@Entity
@Table(name = "recipe_items")
public class RecipeItem {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  public Long productId;

  @ManyToOne
  public Ingredient ingredient;

  public BigDecimal qtyPerUnit = BigDecimal.ZERO;

  public RecipeItem() {}

  public RecipeItem(Long productId, Ingredient ingredient, BigDecimal qtyPerUnit) {
    this.productId = productId;
    this.ingredient = ingredient;
    this.qtyPerUnit = qtyPerUnit;
  }
}
