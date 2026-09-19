package vn.namthang.inventory.service;

import vn.namthang.inventory.api.dto.InventoryDtos.OrderItemQty;
import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Trừ/kiểm tra nguyên liệu theo công thức (recipe/BOM) — tương đương bản gốc
 * vn.namthang.service.InventoryService, chỉ đổi tham số đầu vào từ CafeOrder (không còn
 * truy cập được, Order thuộc order-service) sang List<OrderItemQty> do order-service gửi
 * kèm khi gọi REST nội bộ /internal/inventory/ensure-and-deduct.
 */
@Service
public class InventoryService {
  private final RecipeItemRepository recipeItems;
  private final IngredientRepository ingredients;

  public InventoryService(RecipeItemRepository recipeItems, IngredientRepository ingredients) {
    this.recipeItems = recipeItems;
    this.ingredients = ingredients;
  }

  /**
   * Kiểm tra theo tổng nguyên liệu của cả đơn. Ví dụ hai ly cùng dùng sữa phải cộng nhu
   * cầu của hai ly trước khi so với tồn kho; không được kiểm tra từng ly rồi trừ âm thầm.
   */
  public void ensureStockAvailable(List<OrderItemQty> items) {
    Map<Long, RequiredIngredient> required = requiredIngredients(items);
    List<String> shortages = required.values().stream()
        .filter(entry -> entry.ingredient.stock.compareTo(entry.quantity) < 0)
        .map(entry -> {
          BigDecimal missing = entry.quantity.subtract(entry.ingredient.stock);
          String unit = entry.ingredient.unit == null ? "" : " " + entry.ingredient.unit;
          return entry.ingredient.name + " thiếu " + amount(missing) + unit
              + " (cần " + amount(entry.quantity) + unit + ", còn " + amount(entry.ingredient.stock) + unit + ")";
        })
        .toList();
    if (!shortages.isEmpty()) {
      throw new IllegalStateException("Không đủ nguyên liệu để pha chế: " + String.join("; ", shortages));
    }
  }

  /** Kiểm tra và trừ kho trong cùng một transaction để không thể trừ khi có nguyên liệu thiếu. */
  @Transactional
  public void ensureAndDeduct(List<OrderItemQty> items) {
    ensureStockAvailable(items);
    for (RequiredIngredient entry : requiredIngredients(items).values()) {
      Ingredient ingredient = entry.ingredient;
      ingredient.stock = ingredient.stock.subtract(entry.quantity);
      ingredients.save(ingredient);
    }
  }

  private Map<Long, RequiredIngredient> requiredIngredients(List<OrderItemQty> items) {
    Map<Long, RequiredIngredient> required = new LinkedHashMap<>();
    for (OrderItemQty item : items) {
      for (RecipeItem recipe : recipeItems.findByProductId(item.productId())) {
        BigDecimal needed = recipe.qtyPerUnit.multiply(BigDecimal.valueOf(item.quantity()));
        required.compute(recipe.ingredient.id, (id, current) -> current == null
            ? new RequiredIngredient(recipe.ingredient, needed)
            : new RequiredIngredient(current.ingredient, current.quantity.add(needed)));
      }
    }
    return required;
  }

  private String amount(BigDecimal value) {
    return value.stripTrailingZeros().toPlainString();
  }

  private record RequiredIngredient(Ingredient ingredient, BigDecimal quantity) {}

  /** @deprecated Chỉ giữ lại cho tương thích nội bộ; luồng pha chế dùng ensureAndDeduct(). */
  @Transactional
  public void deductForItems(List<OrderItemQty> items) {
    for (OrderItemQty item : items) {
      for (RecipeItem recipe : recipeItems.findByProductId(item.productId())) {
        Ingredient ingredient = recipe.ingredient;
        BigDecimal needed = recipe.qtyPerUnit.multiply(BigDecimal.valueOf(item.quantity()));
        ingredient.stock = ingredient.stock.subtract(needed).max(BigDecimal.ZERO);
        ingredients.save(ingredient);
      }
    }
  }

  public List<Ingredient> lowStock() {
    return ingredients.findAll().stream().filter(i -> i.stock.compareTo(i.reorderLevel) <= 0).toList();
  }
}
