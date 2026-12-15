package vn.namthang.order.api.internal;

import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.PaymentMethod;
import vn.namthang.order.service.OrderService;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.NoSuchElementException;

/**
 * API nội bộ (KHÔNG qua Kong, chỉ gọi service-to-service trong mạng Docker/K8s nội bộ) —
 * dùng cho payment-service: tạo URL thanh toán VNPay cần biết mã đơn + số tiền, và khi
 * VNPay gọi IPN báo đã thanh toán thì payment-service cần đánh dấu đơn đã trả tiền.
 * Xem ARCHITECTURE.md mục 3.1 (bảng REST đồng bộ) và mục 6 (Kong không route các path
 * /internal/**).
 */
@RestController
@RequestMapping("/internal/orders")
public class InternalOrderController {
  private final OrderService orderService;

  public InternalOrderController(OrderService orderService) {
    this.orderService = orderService;
  }

  public record OrderInfo(Long id, String code, BigDecimal total, String status, String customerPhone,
                          String paymentMethod, String paymentStatus) {}

  @GetMapping("/{id}")
  public OrderInfo one(@PathVariable Long id) {
    CafeOrder order = orderService.get(id);
    return orderInfo(order);
  }

  @GetMapping("/by-code/{code}")
  public OrderInfo byCode(@PathVariable String code) {
    // Trước đây orderService.all() tải toàn bộ đơn hàng rồi lọc bằng Java — payment-service
    // gọi endpoint này ở CẢ 2 bước (tạo link thanh toán + xác nhận IPN), nên lỗi này nhân đôi
    // độ trễ của luồng thanh toán. getByCode() dùng index unique trên "code".
    CafeOrder order = orderService.getByCode(code);
    return orderInfo(order);
  }

  public record MarkPaidRequest(String method, BigDecimal amount) {}

  /** payment-service gọi SAU KHI đã tự xác minh chữ ký VNPay (order-service không biết gì về VNPay). */
  @PostMapping("/by-code/{code}/mark-paid-gateway")
  public OrderInfo markPaidGateway(@PathVariable String code, @RequestBody MarkPaidRequest body) {
    PaymentMethod method;
    try {
      method = PaymentMethod.valueOf(body.method().toUpperCase());
    } catch (IllegalArgumentException | NullPointerException ex) {
      throw new IllegalArgumentException("Phương thức thanh toán không hợp lệ");
    }
    CafeOrder order = orderService.markPaidByGateway(code, method, body.amount());
    return orderInfo(order);
  }

  @PostMapping("/by-code/{code}/cancel-unpaid-gateway")
  public void cancelUnpaidGateway(@PathVariable String code) {
    orderService.cancelUnpaidGatewayOrder(code);
  }

  private OrderInfo orderInfo(CafeOrder order) {
    return new OrderInfo(order.id, order.code, order.total, order.status.name(), order.customerPhone,
        order.paymentMethod == null ? null : order.paymentMethod.name(), order.paymentStatus.name());
  }
}
