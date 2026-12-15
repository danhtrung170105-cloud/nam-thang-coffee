package vn.namthang.inventory.api;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import vn.namthang.inventory.api.dto.InventoryDtos.RecipeRequest;
import vn.namthang.inventory.api.dto.InventoryDtos.RecipeQuantityRequest;
import vn.namthang.inventory.domain.*;
import vn.namthang.inventory.repo.*;
import vn.namthang.inventory.service.*;
import vn.namthang.inventory.kafka.InventoryEventsProducer;
import java.math.BigDecimal;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RecipeQuantityTest {
  private final IngredientRepository ingredients = mock(IngredientRepository.class);
  private final RecipeItemRepository recipes = mock(RecipeItemRepository.class);
  private final InventoryEventsProducer events = mock(InventoryEventsProducer.class);
  private final InventoryController controller = new InventoryController(ingredients, recipes,
      mock(InventoryService.class), mock(StockMovementRepository.class), mock(IdentityClient.class), events);

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings={"0", "-1", "0.0001", "0.009", "0.011", "1.234"})
  void rejectsInvalidValuesBeforeAnyDatabaseWrite(String raw) {
    BigDecimal quantity = raw == null || raw.isEmpty() ? null : new BigDecimal(raw);
    assertThrows(IllegalArgumentException.class, () -> controller.addRecipe(new RecipeRequest(2L, 8L, quantity)));
    assertThrows(IllegalArgumentException.class, () -> controller.updateRecipeQuantity(21L, new RecipeQuantityRequest(quantity)));
    verifyNoInteractions(ingredients, recipes, events);
  }

  @ParameterizedTest
  @ValueSource(strings={"0.01", "0.10", "0.29", "1", "1.2300"})
  void preservesSupportedPrecisionOnCreateAndUpdate(String raw) {
    var quantity = new BigDecimal(raw);
    var ingredient = new Ingredient(); ingredient.id=8L;
    var recipe = new RecipeItem(2L, ingredient, BigDecimal.ONE); recipe.id=21L;
    when(ingredients.findById(8L)).thenReturn(Optional.of(ingredient));
    when(recipes.findById(21L)).thenReturn(Optional.of(recipe));
    when(recipes.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
    assertEquals(quantity, controller.addRecipe(new RecipeRequest(2L, 8L, quantity)).qtyPerUnit);
    assertEquals(quantity, controller.updateRecipeQuantity(21L, new RecipeQuantityRequest(quantity)).qtyPerUnit);
    verify(recipes, times(2)).save(any());
  }
}
