package vn.namthang.inventory.service;

import vn.namthang.inventory.api.dto.InventoryDtos.OrderItemQty;
import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.domain.StockMovement;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import vn.namthang.inventory.repo.StockMovementRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.HashSet;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * Trừ/kiểm tra nguyên liệu theo công thức (recipe/BOM) — tương đương bản gốc
 * vn.namthang.service.InventoryService, chỉ đổi tham số đầu vào từ CafeOrder (không còn
 * truy cập được, Order thuộc order-service) sang List<OrderItemQty> do order-service gửi
 * kèm khi gọi REST nội bộ /internal/inventory/ensure-and-deduct.
 *
 * MỚI (theo quy trình quản lý nguyên liệu — làm nốt các mục còn thiếu so với bản thiết
 * kế): ensureAndDeduct()/refund() giờ khoá từng dòng nguyên liệu (SELECT ... FOR UPDATE
 * qua IngredientRepository.lockById(), theo thứ tự id tăng dần để tránh deadlock giữa các
 * giao dịch cần nhiều nguyên liệu chung) và ghi lại StockMovement cho MỌI lần biến động
 * kho tự động (trừ khi đặt hàng, hoàn khi hủy đơn) — trước đây chỉ nhập kho thủ công mới
 * được ghi lại, phần tiêu hao qua đơn hàng không để lại dấu vết nào để truy vết.
 */
@Service
public class InventoryService {
  // Định lượng mỗi phần topping. Tên khớp catalog-service SeedData và cũng là tên
  // nguyên liệu kho, nhờ vậy từng topping được kiểm tra/trừ/hoàn cùng món chính.
  private static final Map<String, BigDecimal> TOPPING_QUANTITIES = Map.of(
      "trân châu đen", new BigDecimal("0.04"),
      "thạch cà phê", new BigDecimal("0.04"),
      "kem cheese", new BigDecimal("0.05"),
      "trứng nướng", BigDecimal.ONE,
      // MỚI: topping "Kem lạnh" (50.000đ) được thêm ở catalog nhưng chưa có nguyên liệu
      // + định lượng tương ứng trong kho — mọi đơn có topping này bị chặn bằng lỗi
      // "chưa được đồng bộ vào kho". Đã tạo nguyên liệu "Kem lạnh" (đơn vị L, tồn ban
      // đầu 2L, ngưỡng cảnh báo 0.5L) ở trang Quản lý kho; định lượng mỗi phần 0.1L.
      "kem lạnh", new BigDecimal("0.1"));
  private final RecipeItemRepository recipeItems;
  private final IngredientRepository ingredients;
  private final StockMovementRepository stockMovements;

  public InventoryService(RecipeItemRepository recipeItems, IngredientRepository ingredients,
      StockMovementRepository stockMovements) {
    this.recipeItems = recipeItems;
    this.ingredients = ingredients;
    this.stockMovements = stockMovements;
  }

  /** Kiểm tra theo tổng nguyên liệu của cả đơn (không khoá — dùng để xem trước, không dùng để trừ thật). */
  public void ensureStockAvailable(List<OrderItemQty> items) {
    Map<Long, RequiredIngredient> required = requiredIngredients(items);
    List<String> shortages = required.values().stream()
        .filter(entry -> entry.ingredient.stock.compareTo(entry.quantity) < 0)
        .map(entry -> shortageMessage(entry.ingredient, entry.quantity))
        .toList();
    if (!shortages.isEmpty()) {
      throw new IllegalStateException("Không đủ nguyên liệu để pha chế: " + String.join("; ", shortages));
    }
  }

  /**
   * Kiểm tra và trừ kho trong cùng 1 transaction, có khoá bản ghi từng nguyên liệu liên
   * quan — order-service gọi ngay khi khách "Đặt hàng"/gọi thêm món (không còn đợi tới
   * lúc pha chế), nên đây là điểm chặn thật sự chống bán vượt tồn khi nhiều khách đặt
   * cùng lúc (mục 6+7 của quy trình quản lý nguyên liệu).
   */
  @Transactional
  public void ensureAndDeduct(List<OrderItemQty> items, String orderCode) {
    Map<Long, RequiredIngredient> required = requiredIngredients(items);
    if (required.isEmpty()) return;

    List<Long> orderedIds = required.keySet().stream().sorted().toList();
    Map<Long, Ingredient> locked = new LinkedHashMap<>();
    for (Long id : orderedIds) {
      Ingredient ingredient = ingredients.lockById(id)
          .orElseThrow(() -> new IllegalStateException("Không tìm thấy nguyên liệu #" + id));
      locked.put(id, ingredient);
    }

    List<String> shortages = orderedIds.stream()
        .filter(id -> locked.get(id).stock.compareTo(required.get(id).quantity) < 0)
        .map(id -> shortageMessage(locked.get(id), required.get(id).quantity))
        .toList();
    if (!shortages.isEmpty()) {
      throw new IllegalStateException("Không đủ nguyên liệu để pha chế: " + String.join("; ", shortages));
    }

    for (Long id : orderedIds) {
      Ingredient ingredient = locked.get(id);
      BigDecimal needed = required.get(id).quantity;
      ingredient.stock = ingredient.stock.subtract(needed);
      ingredients.save(ingredient);
      logMovement(ingredient, needed.negate(), "Trừ kho tự động — đơn " + orderLabel(orderCode));
    }
  }

  /**
   * MỚI (mục 11 — hoàn kho khi hủy đơn trước khi chế biến): cộng lại đúng số nguyên liệu
   * đã trừ cho các món của đơn bị hủy. order-service chỉ gọi hàm này khi đơn/món chưa
   * từng chuyển sang PREPARING (nguyên liệu vật lý chưa tiêu hao thật) — xem
   * OrderService.transition()/cancelUnpaidOnlineOrder().
   */
  @Transactional
  public void refund(List<OrderItemQty> items, String orderCode) {
    Map<Long, RequiredIngredient> required = requiredIngredients(items);
    if (required.isEmpty()) return;

    for (Long id : required.keySet().stream().sorted().toList()) {
      Ingredient ingredient = ingredients.lockById(id).orElse(null);
      // Nguyên liệu đã bị xoá khỏi danh mục sau khi đơn được tạo — bỏ qua, không được để
      // việc hoàn kho chặn mất thao tác hủy đơn của nhân viên/khách.
      if (ingredient == null) continue;
      BigDecimal qty = required.get(id).quantity;
      ingredient.stock = ingredient.stock.add(qty);
      ingredients.save(ingredient);
      logMovement(ingredient, qty, "Hoàn kho — hủy đơn " + orderLabel(orderCode));
    }
  }

  private void logMovement(Ingredient ingredient, BigDecimal amount, String note) {
    StockMovement movement = new StockMovement();
    movement.ingredient = ingredient;
    movement.amount = amount;
    movement.note = note;
    stockMovements.save(movement);
  }

  private String orderLabel(String orderCode) {
    return orderCode == null || orderCode.isBlank() ? "?" : orderCode;
  }

  private String shortageMessage(Ingredient ingredient, BigDecimal needed) {
    BigDecimal missing = needed.subtract(ingredient.stock);
    String unit = ingredient.unit == null ? "" : " " + ingredient.unit;
    return ingredient.name + " thiếu " + amount(missing) + unit
        + " (cần " + amount(needed) + unit + ", còn " + amount(ingredient.stock) + unit + ")";
  }

  private Map<Long, RequiredIngredient> requiredIngredients(List<OrderItemQty> items) {
    if (items == null || items.isEmpty() || items.stream().anyMatch(i -> i == null
        || i.productId() == null || i.quantity() < 1)) {
      throw new IllegalArgumentException("Số lượng món phải từ 1 trở lên");
    }
    Map<Long, RequiredIngredient> required = new LinkedHashMap<>();
    Map<String, Ingredient> ingredientsByName = ingredients.findAll().stream()
        .collect(Collectors.toMap(item -> normalizeName(item.name), item -> item, (first, ignored) -> first));
    for (OrderItemQty item : items) {
      for (RecipeItem recipe : recipeItems.findByProductId(item.productId())) {
        BigDecimal needed = recipe.qtyPerUnit.multiply(BigDecimal.valueOf(item.quantity()));
        required.compute(recipe.ingredient.id, (id, current) -> current == null
            ? new RequiredIngredient(recipe.ingredient, needed)
            : new RequiredIngredient(current.ingredient, current.quantity.add(needed)));
      }
      for (String topping : toppingNames(item.toppings())) {
        Ingredient ingredient = ingredientsByName.get(normalizeName(topping));
        if (ingredient == null) {
          throw new IllegalStateException("Topping \"" + topping + "\" chưa được đồng bộ vào kho");
        }
        BigDecimal qtyPerPortion = TOPPING_QUANTITIES.get(normalizeName(topping));
        if (qtyPerPortion == null) {
          throw new IllegalStateException("Topping \"" + topping + "\" chưa có định lượng kho");
        }
        BigDecimal needed = qtyPerPortion.multiply(BigDecimal.valueOf(item.quantity()));
        required.compute(ingredient.id, (id, current) -> current == null
            ? new RequiredIngredient(ingredient, needed)
            : new RequiredIngredient(current.ingredient, current.quantity.add(needed)));
      }
    }
    return required;
  }

  private List<String> toppingNames(String toppings) {
    if (toppings == null || toppings.isBlank()) return List.of();
    return java.util.Arrays.stream(toppings.split("\\s*,\\s*"))
        .map(String::trim)
        .filter(name -> !name.isBlank())
        .toList();
  }

  private String normalizeName(String name) {
    return name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
  }

  private String amount(BigDecimal value) {
    return value.stripTrailingZeros().toPlainString();
  }

  private record RequiredIngredient(Ingredient ingredient, BigDecimal quantity) {}

  /** @deprecated Chỉ giữ lại cho tương thích nội bộ; luồng đặt hàng dùng ensureAndDeduct(). */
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

  /**
   * MỚI (mục 4/9/10 — hết hàng tự động theo công thức + tồn kho): món nào có khai báo
   * công thức mà tồn hiện tại không đủ pha 1 phần thì coi là hết hàng — dùng để
   * catalog-service tự ẩn khỏi thực đơn khách, KHÔNG cần nhân viên tắt tay. Món chưa
   * khai báo công thức thì không nằm trong tập này (không quản lý theo kho, giữ nguyên
   * hành vi cũ — chỉ phụ thuộc nút bật/tắt thủ công của nhân viên).
   */
  public Set<Long> outOfStockProductIds() {
    Map<Long, List<RecipeItem>> byProduct = recipeItems.findAll().stream()
        .collect(Collectors.groupingBy(r -> r.productId));
    Set<Long> outOfStock = new HashSet<>();
    byProduct.forEach((productId, recipe) -> {
      boolean enoughForOnePortion = recipe.stream()
          .allMatch(r -> r.ingredient.stock.compareTo(r.qtyPerUnit) >= 0);
      if (!enoughForOnePortion) outOfStock.add(productId);
    });
    return outOfStock;
  }

  /**
   * MỚI (mục 5 — giới hạn số lượng khách có thể đặt): với mỗi món có công thức, tính số
   * phần tối đa còn pha được = min trên các nguyên liệu của (tồn / định lượng mỗi phần),
   * làm tròn xuống. Món chưa khai báo công thức thì không có mặt trong map này — phía
   * frontend hiểu "không có trong map" là không giới hạn theo kho.
   */
  public Map<Long, Integer> maxSellableQuantities() {
    Map<Long, List<RecipeItem>> byProduct = recipeItems.findAll().stream()
        .collect(Collectors.groupingBy(r -> r.productId));
    Map<Long, Integer> result = new LinkedHashMap<>();
    byProduct.forEach((productId, recipe) -> {
      int maxQty = recipe.stream()
          .filter(r -> r.qtyPerUnit != null && r.qtyPerUnit.compareTo(BigDecimal.ZERO) > 0)
          .map(r -> r.ingredient.stock.divide(r.qtyPerUnit, 0, RoundingMode.FLOOR).intValue())
          .min(Integer::compareTo)
          .orElse(0);
      result.put(productId, Math.max(maxQty, 0));
    });
    return result;
  }

  /**
   * MỚI: giống maxSellableQuantities() nhưng theo TOPPING thay vì công thức món chính.
   * maxSellableQuantities() chỉ tính theo RecipeItem của món — khi hết nguyên liệu riêng
   * của 1 topping (VD "Kem lạnh"), món chính vẫn còn đủ nguyên liệu nên map đó không phát
   * hiện ra, khiến màn hình khách (Checkout.jsx) rơi về thông báo chung chung "một số món
   * không đủ nguyên liệu" thay vì nêu rõ topping nào và còn bao nhiêu phần. Trả về map
   * tên topping (đã chuẩn hoá thường, khớp key của TOPPING_QUANTITIES) -> số phần tối đa
   * còn pha được. Topping chưa có nguyên liệu khớp tên trong kho thì không có mặt trong
   * map này — cũng giống quy ước "không có trong map = không giới hạn theo kho".
   */
  public Map<String, Integer> maxSellableToppingPortions() {
    Map<String, Ingredient> ingredientsByName = ingredients.findAll().stream()
        .collect(Collectors.toMap(i -> normalizeName(i.name), i -> i, (first, ignored) -> first));
    Map<String, Integer> result = new LinkedHashMap<>();
    TOPPING_QUANTITIES.forEach((toppingName, qtyPerPortion) -> {
      Ingredient ingredient = ingredientsByName.get(toppingName);
      if (ingredient == null || qtyPerPortion.compareTo(BigDecimal.ZERO) <= 0) return;
      int maxPortions = ingredient.stock.divide(qtyPerPortion, 0, RoundingMode.FLOOR).intValue();
      result.put(toppingName, Math.max(maxPortions, 0));
    });
    return result;
  }
}
