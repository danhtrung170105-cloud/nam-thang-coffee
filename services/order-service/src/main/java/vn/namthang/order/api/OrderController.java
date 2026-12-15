package vn.namthang.order.api;

import jakarta.validation.Valid;
import vn.namthang.order.api.dto.OrderDtos.AddItemsRequest;
import vn.namthang.order.api.dto.OrderDtos.AddItemsToTableRequest;
import vn.namthang.order.api.dto.OrderDtos.CreateOrderRequest;
import vn.namthang.order.api.dto.OrderDtos.PayRequest;
import vn.namthang.order.api.dto.OrderDtos.UpdateOrderContactRequest;
import vn.namthang.order.api.dto.OrderDtos.UpdateOrderItemsRequest;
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
import java.util.Map;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Tương đương bản gốc (vn.namthang.api.OrderController) — path/quyền/contract giữ nguyên. */
@RestController
@RequestMapping("/api/orders")
public class OrderController {
  private final OrderService orderService;
  private final OrderRepository orderRepository;
  private final ObjectMapper objectMapper;

  public OrderController(OrderService orderService, OrderRepository orderRepository, ObjectMapper objectMapper) {
    this.orderService = orderService;
    this.orderRepository = orderRepository;
    this.objectMapper = objectMapper;
  }

  @GetMapping
  @PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
  public List<CafeOrder> all() {
    return orderService.all();
  }

  @GetMapping("/mine")
  public List<CafeOrder> mine(@AuthenticationPrincipal CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    return orderService.forCustomer(principal.id());
  }

  @GetMapping("/{id}")
  @PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
  public CafeOrder one(@PathVariable Long id) {
    return orderService.get(id);
  }

  @GetMapping("/track/{code}")
  public Map<String, Object> track(@PathVariable String code, @AuthenticationPrincipal CurrentUser principal) {
    // Trước đây findAll().stream().filter(...) quét TOÀN BỘ đơn hàng cho mỗi lượt khách
    // bấm "theo dõi đơn hàng" ngay sau khi đặt/thanh toán — dùng repository query có sẵn
    // (index unique trên "code") thay vì Java stream trên toàn bảng.
    CafeOrder order = orderRepository.findByCodeIgnoreCase(code)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + code));
    Map<String, Object> result = objectMapper.convertValue(order, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
    if (result.get("table") instanceof Map<?, ?> table) table.remove("qrToken");
    boolean owner = principal != null && principal.id().equals(order.customerId);
    boolean staff = principal != null && java.util.Set.of("BARISTA", "CASHIER", "MANAGER", "OWNER").contains(principal.role());
    if (!owner && !staff) {
      if (result.get("items") instanceof List<?> items) {
        items.forEach(item -> { if (item instanceof Map<?, ?> fields) fields.remove("note"); });
      }
      result.remove("customerName");
      result.remove("customerPhone");
      result.remove("deliveryAddress");
      result.remove("note");
      result.remove("customerId");
      result.remove("customer");
      result.remove("waiterId");
      result.remove("waiter");
    }
    return result;
  }

  @PostMapping
  public CafeOrder create(@Valid @RequestBody CreateOrderRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.create(body, principal);
  }

  @PostMapping("/staff")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public CafeOrder createForGuest(@Valid @RequestBody CreateOrderRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.createForGuest(body, principal);
  }

  @PostMapping("/{id}/items")
  public CafeOrder addItems(@PathVariable Long id, @Valid @RequestBody AddItemsRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.addItems(id, body.items(), principal);
  }

  @PatchMapping("/{id}/contact")
  public CafeOrder updateContact(@PathVariable Long id, @RequestBody UpdateOrderContactRequest body,
      @AuthenticationPrincipal CurrentUser principal) {
    return orderService.updateCustomerContact(id, body, principal);
  }

  @PatchMapping("/{id}/items")
  public CafeOrder updateItems(@PathVariable Long id, @Valid @RequestBody UpdateOrderItemsRequest body,
      @AuthenticationPrincipal CurrentUser principal) {
    return orderService.updateCustomerItems(id, body.items(), principal);
  }

  @PostMapping("/{id}/cancel")
  public CafeOrder cancelByCustomer(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.cancelByCustomer(id, principal);
  }

  /** Công khai cho khách quét QR tại bàn: chỉ gộp vào bill tiền mặt chưa bắt đầu pha. */
  @PostMapping("/add-items-to-table")
  public CafeOrder addItemsToTable(@Valid @RequestBody AddItemsToTableRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.addItemsToActiveTable(body.tableCode(), body.items(), principal);
  }

  @PatchMapping("/{id}/status")
  @PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
  public CafeOrder status(@PathVariable Long id, @RequestParam OrderStatus value, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.transition(id, value, principal);
  }

  @PostMapping("/{id}/pay")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public CafeOrder pay(@PathVariable Long id, @Valid @RequestBody PayRequest body, @AuthenticationPrincipal CurrentUser principal) {
    return orderService.pay(id, body.method(), principal);
  }

  /** Khách hủy trước khi hoàn tất cổng thanh toán: trả món về giỏ, không để đơn treo. */
  @PostMapping("/{id}/cancel-unpaid-online")
  public void cancelUnpaidOnline(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal) {
    orderService.cancelUnpaidGatewayOrderForCustomer(id, principal);
  }
}
