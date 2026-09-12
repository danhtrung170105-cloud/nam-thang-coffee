package vn.namthang.order.api;

import vn.namthang.order.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.order.service.DashboardService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/** Giữ nguyên y hệt bản gốc (vn.namthang.api.DashboardController). */
@RestController
@RequestMapping("/api/dashboard")
@PreAuthorize("hasAnyRole('MANAGER','OWNER')")
public class DashboardController {
  private final DashboardService service;

  public DashboardController(DashboardService service) {
    this.service = service;
  }

  @GetMapping
  public DashboardResponse dashboard(@RequestParam(defaultValue = "7") int days) {
    return service.build(days);
  }
}
