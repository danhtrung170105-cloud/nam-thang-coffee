package vn.namthang.inventory.service;

import vn.namthang.inventory.api.dto.InventoryDtos.OrderItemQty;
import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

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

  public void ensureStockAvailable(List<OrderItemQty> items) {
    for (OrderItemQty item : items) {
      for (RecipeItem recipe : recipeItems.findByProductId(item.productId())) {
        BigDecimal needed = recipe.qtyPerUnit.multiply(BigDecimal.valueOf(item.quantity()));
        if (recipe.ingredient.stock.compareTo(needed) < 0) {
          throw new IllegalStateException(
              "Nguyên liệu " + recipe.ingredient.name + " không đủ để pha chế \"" + item.productName() + "\"");
        }
      }
    }
  }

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
