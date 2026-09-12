package vn.namthang.inventory.config;

import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;

/**
 * Nguyên liệu + công thức mẫu — tương đương phần ingredients/recipes trong SeedData.java
 * gốc. productId ở đây PHẢI khớp với thứ tự tạo product bên catalog-service's SeedData
 * (1=Cà phê sữa đá, 2=Bạc xỉu, 3=Matcha Latte, 4=Trà đào cam sả, 5=Trà sữa trân châu —
 * đúng thứ tự IDENTITY tăng dần khi catalog-service khởi động lần đầu trên DB rỗng).
 */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedInventory(IngredientRepository ingredients, RecipeItemRepository recipes) {
    return args -> {
      if (ingredients.count() == 0) {
        Ingredient caPheHat = ingredients.save(new Ingredient("Cà phê hạt", "kg", new BigDecimal("3.2"), new BigDecimal("1.0")));
        Ingredient suaTuoi = ingredients.save(new Ingredient("Sữa tươi", "L", new BigDecimal("12"), new BigDecimal("15")));
        Ingredient matchaBot = ingredients.save(new Ingredient("Bột matcha", "kg", new BigDecimal("0.4"), new BigDecimal("0.5")));
        Ingredient syrupDao = ingredients.save(new Ingredient("Syrup đào", "chai", new BigDecimal("8"), new BigDecimal("3")));
        Ingredient traLipton = ingredients.save(new Ingredient("Trà lipton", "hộp", new BigDecimal("6"), new BigDecimal("2")));
        Ingredient tranChau = ingredients.save(new Ingredient("Trân châu đen", "kg", new BigDecimal("5"), new BigDecimal("2")));
        ingredients.save(new Ingredient("Cam tươi", "kg", new BigDecimal("10"), new BigDecimal("3")));
        ingredients.save(new Ingredient("Xoài", "kg", new BigDecimal("6"), new BigDecimal("2")));

        // productId khớp thứ tự tạo trong catalog-service/SeedData (xem ghi chú ở class-level).
        recipes.save(new RecipeItem(1L, caPheHat, new BigDecimal("0.03")));
        recipes.save(new RecipeItem(1L, suaTuoi, new BigDecimal("0.06")));

        recipes.save(new RecipeItem(2L, caPheHat, new BigDecimal("0.02")));
        recipes.save(new RecipeItem(2L, suaTuoi, new BigDecimal("0.12")));

        recipes.save(new RecipeItem(3L, matchaBot, new BigDecimal("0.02")));
        recipes.save(new RecipeItem(3L, suaTuoi, new BigDecimal("0.1")));

        recipes.save(new RecipeItem(4L, traLipton, new BigDecimal("0.015")));
        recipes.save(new RecipeItem(4L, syrupDao, new BigDecimal("0.05")));

        recipes.save(new RecipeItem(5L, traLipton, new BigDecimal("0.015")));
        recipes.save(new RecipeItem(5L, suaTuoi, new BigDecimal("0.05")));
        recipes.save(new RecipeItem(5L, tranChau, new BigDecimal("0.04")));
      }
    };
  }
}
