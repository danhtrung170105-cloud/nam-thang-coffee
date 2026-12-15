package vn.namthang.inventory.api;

import vn.namthang.inventory.api.dto.InventoryDtos.RecipeRequest;
import vn.namthang.inventory.api.dto.InventoryDtos.RecipeQuantityRequest;
import vn.namthang.inventory.api.dto.InventoryDtos.RestockRequest;
import vn.namthang.inventory.api.dto.InventoryDtos.UpdateIngredientRequest;
import vn.namthang.inventory.domain.Ingredient;
import vn.namthang.inventory.domain.RecipeItem;
import vn.namthang.inventory.domain.StockMovement;
import vn.namthang.inventory.kafka.InventoryEventsProducer;
import vn.namthang.inventory.repo.IngredientRepository;
import vn.namthang.inventory.repo.RecipeItemRepository;
import vn.namthang.inventory.repo.StockMovementRepository;
import vn.namthang.inventory.security.CurrentUser;
import vn.namthang.inventory.service.IdentityClient;
import vn.namthang.inventory.service.InventoryService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Tương đương bản gốc (vn.namthang.api.InventoryController) — path/quyền giữ nguyên, chỉ
 * thêm gọi InventoryEventsProducer sau mỗi lần thay đổi (MỚI — đồng bộ dữ liệu kho giữa
 * Quản lý và Nhân viên, xem InventoryEventsProducer).
 */
@RestController
@RequestMapping("/api/inventory")
@PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
public class InventoryController {
  private final IngredientRepository ingredients;
  private final RecipeItemRepository recipeItems;
  private final InventoryService inventoryService;
  private final StockMovementRepository stockMovements;
  private final IdentityClient identity;
  private final InventoryEventsProducer events;

  public InventoryController(IngredientRepository ingredients, RecipeItemRepository recipeItems,
      InventoryService inventoryService, StockMovementRepository stockMovements, IdentityClient identity,
      InventoryEventsProducer events) {
    this.ingredients = ingredients;
    this.recipeItems = recipeItems;
    this.inventoryService = inventoryService;
    this.stockMovements = stockMovements;
    this.identity = identity;
    this.events = events;
  }

  @GetMapping("/ingredients")
  public List<Ingredient> ingredients() {
    return ingredients.findAll();
  }

  @GetMapping("/low-stock")
  public List<Ingredient> lowStock() {
    return inventoryService.lowStock();
  }

  /**
   * MỚI: cho trang Quản lý thực đơn (nhân viên) biết món nào đang tự động ẩn khỏi thực
   * đơn khách do thiếu nguyên liệu (khác với nút "Đánh dấu hết hàng" thủ công), để không
   * bị bất ngờ khi thấy món "biến mất" dù chưa ai bấm tắt — ví dụ do nhập sai số liệu
   * tồn kho. Nhân viên vẫn luôn có thể bấm nút thủ công để ép món ngừng bán bất kể kho.
   */
  @GetMapping("/out-of-stock-products")
  public java.util.Set<Long> outOfStockProducts() {
    return inventoryService.outOfStockProductIds();
  }

  /**
   * MỚI (mục 5 — giới hạn số lượng khách có thể đặt theo tồn kho): công khai (permitAll)
   * vì trang đặt món của khách cần gọi được — chỉ là dữ liệu đọc, không đổi trạng thái gì
   * nên không cần đăng nhập, khác các thao tác quản lý kho khác trong controller này.
   */
  @PreAuthorize("permitAll()")
  @GetMapping("/max-sellable-quantities")
  public java.util.Map<Long, Integer> maxSellableQuantities() {
    return inventoryService.maxSellableQuantities();
  }

  /**
   * MỚI: phần bù của max-sellable-quantities ở mức TOPPING — xem javadoc
   * InventoryService.maxSellableToppingPortions(). Cũng công khai vì cùng mục đích: trang
   * đặt món của khách cần gọi được để báo đúng topping nào hết/còn ít, không cần đăng nhập.
   */
  @PreAuthorize("permitAll()")
  @GetMapping("/max-sellable-toppings")
  public java.util.Map<String, Integer> maxSellableToppings() {
    return inventoryService.maxSellableToppingPortions();
  }

  @PatchMapping("/ingredients/{id}/stock")
  public Ingredient restock(@PathVariable Long id, @RequestBody RestockRequest body,
      @AuthenticationPrincipal CurrentUser principal) {
    if (body.amount() == null || body.amount().compareTo(BigDecimal.ZERO) <= 0) {
      throw new IllegalArgumentException("Số lượng nhập phải lớn hơn 0");
    }
    Ingredient existing = ingredients.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy nguyên liệu"));
    existing.stock = existing.stock.add(body.amount());
    ingredients.save(existing);

    StockMovement movement = new StockMovement();
    movement.ingredient = existing;
    movement.amount = body.amount();
    movement.note = body.note();
    if (principal != null) {
      movement.performedById = principal.id();
      var user = identity.find(principal.id());
      movement.performedByName = user != null ? user.fullName() : principal.email();
      movement.performedByRole = principal.role();
    }
    stockMovements.save(movement);
    events.changed("INGREDIENT", id);

    return existing;
  }

  @GetMapping("/stock-movements")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public List<StockMovement> stockMovements(
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to) {
    if (from == null && to == null) return stockMovements.findTop100ByOrderByCreatedAtDesc();
    LocalDate start = from == null ? LocalDate.of(2000, 1, 1) : from;
    LocalDate end = to == null ? LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")) : to;
    if (end.isBefore(start)) throw new IllegalArgumentException("Khoảng thời gian không hợp lệ");
    ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
    Instant fromInstant = start.atStartOfDay(zone).toInstant();
    Instant toExclusive = end.plusDays(1).atStartOfDay(zone).toInstant();
    return stockMovements.findTop100ByCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByCreatedAtDesc(fromInstant, toExclusive);
  }

  @PostMapping("/ingredients")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Ingredient createIngredient(@RequestBody Ingredient body) {
    validateIngredientAmounts(body.stock, body.reorderLevel);
    body.id = null;
    Ingredient saved = ingredients.save(body);
    events.changed("INGREDIENT", saved.id);
    return saved;
  }

  /**
   * MỚI (mục 12 — điều chỉnh kho có lý do): trước đây PATCH thẳng tồn kho qua đây (dùng
   * cho kiểm kê/hao hụt/hư hỏng) không để lại dấu vết gì — sửa xong là mất luôn số cũ,
   * không biết ai sửa, sửa bao nhiêu, vì sao. Giờ nếu "stock" thay đổi so với tồn hiện
   * tại thì bắt buộc phải có "reason", và chênh lệch được ghi lại thành 1 StockMovement
   * (dương nếu tăng, âm nếu giảm — ví dụ hao hụt/hư hỏng) giống hệt cách nhập kho
   * (restock()) đã làm.
   */
  @PatchMapping("/ingredients/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public Ingredient updateIngredient(@PathVariable Long id, @RequestBody UpdateIngredientRequest body,
      @AuthenticationPrincipal CurrentUser principal) {
    Ingredient existing = ingredients.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy nguyên liệu"));
    BigDecimal oldStock = existing.stock;
    BigDecimal newStock = body.stock() == null ? oldStock : body.stock();
    validateIngredientAmounts(newStock, body.reorderLevel());
    BigDecimal delta = newStock.subtract(oldStock);
    if (delta.compareTo(BigDecimal.ZERO) != 0 && (body.reason() == null || body.reason().isBlank())) {
      throw new IllegalArgumentException("Vui lòng nhập lý do khi thay đổi tồn kho (ví dụ: kiểm kê, hao hụt, hư hỏng)");
    }
    existing.name = body.name();
    existing.unit = body.unit();
    existing.stock = newStock;
    existing.reorderLevel = body.reorderLevel();
    Ingredient saved = ingredients.save(existing);

    if (delta.compareTo(BigDecimal.ZERO) != 0) {
      StockMovement movement = new StockMovement();
      movement.ingredient = saved;
      movement.amount = delta;
      movement.note = "Điều chỉnh kho — " + body.reason().trim();
      if (principal != null) {
        movement.performedById = principal.id();
        var user = identity.find(principal.id());
        movement.performedByName = user != null ? user.fullName() : principal.email();
        movement.performedByRole = principal.role();
      }
      stockMovements.save(movement);
    }

    events.changed("INGREDIENT", id);
    return saved;
  }

  @DeleteMapping("/ingredients/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void deleteIngredient(@PathVariable Long id) {
    ingredients.deleteById(id);
    events.changed("INGREDIENT", id);
  }

  @GetMapping("/recipes/{productId}")
  public List<RecipeItem> recipesFor(@PathVariable Long productId) {
    return recipeItems.findByProductId(productId);
  }

  @PostMapping("/recipes")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public RecipeItem addRecipe(@RequestBody RecipeRequest body) {
    validateRecipeQuantity(body.qtyPerUnit());
    if (body.productId() == null || body.ingredientId() == null) {
      throw new IllegalArgumentException("Vui lòng chọn món và nguyên liệu");
    }
    Ingredient ingredient = ingredients.findById(body.ingredientId()).orElseThrow(() -> new NoSuchElementException("Không tìm thấy nguyên liệu"));
    RecipeItem saved = recipeItems.save(new RecipeItem(body.productId(), ingredient, body.qtyPerUnit()));
    events.changed("RECIPE", saved.id);
    return saved;
  }

  /** Cập nhật định lượng mặc định của một nguyên liệu trong công thức món. */
  @PatchMapping("/recipes/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public RecipeItem updateRecipeQuantity(@PathVariable Long id, @RequestBody RecipeQuantityRequest body) {
    validateRecipeQuantity(body.qtyPerUnit());
    RecipeItem recipe = recipeItems.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy công thức"));
    recipe.qtyPerUnit = body.qtyPerUnit();
    RecipeItem saved = recipeItems.save(recipe);
    events.changed("RECIPE", id);
    return saved;
  }

  private static void validateRecipeQuantity(BigDecimal quantity) {
    if (quantity == null || quantity.compareTo(new BigDecimal("0.01")) < 0
        || quantity.stripTrailingZeros().scale() > 2) {
      throw new IllegalArgumentException("Định lượng tối thiểu 0,01 và tối đa 2 số thập phân");
    }
  }

  @DeleteMapping("/recipes/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void deleteRecipe(@PathVariable Long id) {
    recipeItems.deleteById(id);
    events.changed("RECIPE", id);
  }

  private void validateIngredientAmounts(BigDecimal stock, BigDecimal reorderLevel) {
    if ((stock != null && stock.signum() < 0)
        || (reorderLevel != null && reorderLevel.signum() < 0)) {
      throw new IllegalArgumentException("Tồn kho và ngưỡng cảnh báo không thể là số âm");
    }
  }
}
