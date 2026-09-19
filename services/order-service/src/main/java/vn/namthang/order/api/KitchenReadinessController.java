package vn.namthang.order.api;

import vn.namthang.order.service.InventoryClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Trạng thái phụ thuộc cần thiết trước khi barista bắt đầu pha chế. */
@RestController
@RequestMapping("/api/orders")
public class KitchenReadinessController {
  private final InventoryClient inventory;

  public KitchenReadinessController(InventoryClient inventory) {
    this.inventory = inventory;
  }

  public record KitchenReadiness(boolean inventoryReady) {}

  @GetMapping("/kitchen-readiness")
  @PreAuthorize("hasAnyRole('BARISTA','MANAGER','OWNER')")
  public KitchenReadiness readiness() {
    return new KitchenReadiness(inventory.isReady());
  }
}
