package vn.namthang.order.api.internal;

import vn.namthang.order.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.order.service.DashboardService;
import org.springframework.web.bind.annotation.*;

/**
 * ai-service gọi endpoint này (không qua Kong, không cần JWT) để lấy số liệu bán hàng thật
 * cho tính năng "Nhận xét AI cho quản lý" (managerInsight) và làm ngữ cảnh RAG cho câu hỏi
 * "món nào bán chạy". Bản thân ai-service vẫn tự kiểm tra role MANAGER/OWNER từ JWT của
 * người dùng cuối trước khi cho phép gọi tính năng này (xem ai-service SecurityConfig) —
 * endpoint nội bộ này chỉ tin tưởng mạng nội bộ giữa các service, giống InternalOrderController.
 */
@RestController
@RequestMapping("/internal/dashboard")
public class InternalDashboardController {
  private final DashboardService service;

  public InternalDashboardController(DashboardService service) {
    this.service = service;
  }

  @GetMapping
  public DashboardResponse dashboard(@RequestParam(defaultValue = "7") int days) {
    return service.build(days);
  }
}
