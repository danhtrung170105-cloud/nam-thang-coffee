package vn.namthang.inventory.config;

import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.util.List;

/**
 * Nguyên liệu + công thức mẫu — tương đương phần ingredients/recipes trong SeedData.java
 * gốc. productId ở đây PHẢI khớp với thứ tự tạo product bên catalog-service's SeedData
 * (1=Cà phê sữa đá … 9=Bánh flan caramel — đúng thứ tự IDENTITY tăng dần khi
 * catalog-service khởi động lần đầu trên DB rỗng).
 */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedInventory(IngredientRepository ingredients, RecipeItemRepository recipes) {
    return args -> {
      // Dữ liệu cũ đã có kho vẫn cần nhận các nguyên liệu/công thức mới. Vì vậy seed
      // theo từng bản ghi (idempotent), không còn chỉ chạy khi bảng ingredients trống.
      Ingredient caPheHat = ingredient(ingredients, "Cà phê hạt", "kg", "3.2", "1.0");
      Ingredient suaTuoi = ingredient(ingredients, "Sữa tươi", "L", "12", "15");
      Ingredient matchaBot = ingredient(ingredients, "Bột matcha", "kg", "0.4", "0.5");
      Ingredient syrupDao = ingredient(ingredients, "Syrup đào", "chai", "8", "3");
      Ingredient traLipton = ingredient(ingredients, "Trà lipton", "hộp", "6", "2");
      Ingredient tranChau = ingredient(ingredients, "Trân châu đen", "kg", "5", "2");
      Ingredient thachCaPhe = ingredient(ingredients, "Thạch cà phê", "kg", "3", "1");
      Ingredient kemCheese = ingredient(ingredients, "Kem cheese", "kg", "3", "1");
      Ingredient trungNuong = ingredient(ingredients, "Trứng nướng", "cái", "24", "6");
      Ingredient camTuoi = ingredient(ingredients, "Cam tươi", "kg", "10", "3");
      Ingredient xoai = ingredient(ingredients, "Xoài", "kg", "6", "2");
      Ingredient croissant = ingredient(ingredients, "Bánh croissant", "cái", "20", "5");
      Ingredient flan = ingredient(ingredients, "Bánh flan caramel", "cái", "20", "5");

      // productId khớp thứ tự dữ liệu mẫu catalog-service. Bổ sung cả toàn bộ món trong
      // thực đơn để pha chế không bị bỏ qua khâu kiểm kho.
      recipe(recipes, 1L, caPheHat, "0.03"); recipe(recipes, 1L, suaTuoi, "0.06");
      recipe(recipes, 2L, caPheHat, "0.02"); recipe(recipes, 2L, suaTuoi, "0.12");
      recipe(recipes, 3L, matchaBot, "0.02"); recipe(recipes, 3L, suaTuoi, "0.1");
      recipe(recipes, 4L, traLipton, "0.015"); recipe(recipes, 4L, syrupDao, "0.05"); recipe(recipes, 4L, camTuoi, "0.08");
      recipe(recipes, 5L, traLipton, "0.015"); recipe(recipes, 5L, suaTuoi, "0.05"); recipe(recipes, 5L, tranChau, "0.04");
      recipe(recipes, 6L, camTuoi, "0.25");
      recipe(recipes, 7L, xoai, "0.20"); recipe(recipes, 7L, suaTuoi, "0.08");
      recipe(recipes, 8L, croissant, "1");
      recipe(recipes, 9L, flan, "1");
    };
  }

  private Ingredient ingredient(IngredientRepository ingredients, String name, String unit, String stock, String reorderLevel) {
    return ingredients.findAll().stream().filter(item -> name.equalsIgnoreCase(item.name)).findFirst()
        .orElseGet(() -> ingredients.save(new Ingredient(name, unit, new BigDecimal(stock), new BigDecimal(reorderLevel))));
  }

  private void recipe(RecipeItemRepository recipes, Long productId, Ingredient ingredient, String qty) {
    List<RecipeItem> existing = recipes.findByProductId(productId);
    boolean present = existing.stream().anyMatch(item -> item.ingredient != null && item.ingredient.id.equals(ingredient.id));
    if (!present) recipes.save(new RecipeItem(productId, ingredient, new BigDecimal(qty)));
  }
}
