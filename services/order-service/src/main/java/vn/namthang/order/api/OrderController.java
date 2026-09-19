package vn.namthang.order.api;

import jakarta.validation.Valid;
import vn.namthang.order.api.dto.OrderDtos.AddItemsRequest;
import vn.namthang.order.api.dto.OrderDtos.AddItemsToTableRequest;
import vn.namthang.order.api.dto.OrderDtos.CreateOrderRequest;
import vn.namthang.order.api.dto.OrderDtos.PayRequest;
import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.OrderStatus;
import vn.namthang.order.exception.ApiException;
import vn.namthang.order.repo.OrderRepository;
import vn.namthang.order.security.CurrentUser;
import vn.namthang.order.service.OrderService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.NoSuchElementException;

/** Tương đương bản gốc (vn.namthang.api.OrderController) — path/quyền/contract giữ nguyên. */
@RestController
@RequestMapping("/api/orders")
public class OrderController {
  private final OrderService orderService;
  private final OrderRepository orderRepository;

  public OrderController(OrderService orderService, OrderRepository orderRepository) {
    this.orderService = orderService;
    this.orderRepository = orderRepository;
  }

  @GetMapping
  @PreAuthorize("hasAnyRole('STAFF','BARISTA','CASHIER','MANAGER','OWNER')")
  public List<CafeOrder> all() {
    return orderService.all();
  }

  @GetMapping("/mine")
  public List<CafeOrder> mine(@AuthenticationPrincipal CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    return orderService.forCustomer(principal.id());
  }

  @GetMapping("/{id}")
  public CafeOrder one(@PathVariable Long id) {
    return orderService.get(id);
  }

  @GetMapping("/track/{code}")
  public CafeOrder track(@PathVariable String code) {
    // Trước đây findAll().stream().filter(...) quét TOÀN BỘ đơn hàng cho mỗi lượt khách
    // bấm "theo dõi đơn hàng" ngay sau khi đặt/thanh toán — dùng repository query có sẵn
    // (index unique trên "code") thay vì Java stream trên toàn bảng.
    return orderRepository.findByCodeIgnoreCase(code)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + code));
  }

  @PostMapping
  public CafeOrder create(@Valid @RequestBody CreateOrderRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.create(body, principal);
  }

  @PostMapping("/{id}/items")
  public CafeOrder addItems(@PathVariable Long id, @Valid @RequestBody AddItemsRequest body) {
    return orderService.addItems(id, body.items());
  }

  /** Công khai cho khách quét QR tại bàn: món gọi thêm được gộp vào đơn còn mở của bàn. */
  @PostMapping("/add-items-to-table")
  public CafeOrder addItemsToTable(@Valid @RequestBody AddItemsToTableRequest body) {
    return orderService.addItemsToActiveTable(body.tableCode(), body.items());
  }

  @PatchMapping("/{id}/status")
  @PreAuthorize("hasAnyRole('STAFF','BARISTA','CASHIER','MANAGER','OWNER')")
  public CafeOrder status(@PathVariable Long id, @RequestParam OrderStatus value, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.transition(id, value, principal);
  }

  @PostMapping("/{id}/pay")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER','STAFF')")
  public CafeOrder pay(@PathVariable Long id, @Valid @RequestBody PayRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.pay(id, body.method(), principal);
  }

  /** Khách hủy trước khi hoàn tất cổng thanh toán: trả món về giỏ, không để đơn treo. */
  @PostMapping("/{id}/cancel-unpaid-online")
  public void cancelUnpaidOnline(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal) {
    orderService.cancelUnpaidGatewayOrderForCustomer(id, principal);
  }
}
