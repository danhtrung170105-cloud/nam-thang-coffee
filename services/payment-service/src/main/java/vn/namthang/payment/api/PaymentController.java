package vn.namthang.payment.api;

import jakarta.servlet.http.HttpServletRequest;
import vn.namthang.payment.service.OrderClient;
import vn.namthang.payment.service.OrderClient.OrderInfo;
import vn.namthang.payment.service.MomoService;
import vn.namthang.payment.service.ZaloPayService;
import vn.namthang.payment.service.VnPayService;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.HttpClientErrorException;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Tương đương bản gốc (vn.namthang.api.PaymentController) — path/hành vi giữ nguyên. Khác
 * biệt DUY NHẤT: không còn OrderRepository/OrderService cùng process, đọc/ghi trạng thái
 * đơn qua OrderClient (REST nội bộ sang order-service). Endpoint công khai — khách chưa
 * đăng nhập vẫn phải gọi được (payment-service không bật Spring Security, xem pom.xml).
 */
@RestController
@RequestMapping("/api/payments")
@CrossOrigin(origins = "*")
public class PaymentController {
  private final VnPayService vnPay;
  private final MomoService momo;
  private final ZaloPayService zaloPay;
  private final OrderClient orders;

  public PaymentController(VnPayService vnPay, MomoService momo, ZaloPayService zaloPay, OrderClient orders) {
    this.vnPay = vnPay;
    this.momo = momo;
    this.zaloPay = zaloPay;
    this.orders = orders;
  }

  public record PaymentUrlResponse(String paymentUrl) {}

  /**
   * Endpoint nhẹ để frontend đánh thức payment-service ngay khi khách vào checkout.
   * Không tạo giao dịch, không đọc đơn và không gọi cổng thanh toán; nhờ đó thao tác bấm
   * VNPay đầu tiên không phải chịu thời gian cold-start của Render.
   */
  @GetMapping("/warm")
  public Map<String, String> warm() {
    return Map.of("status", "ready");
  }

  /** Khách bấm "Thanh toán VNPay" ở trang xác nhận đơn -> lấy link rồi redirect sang VNPay. */
  @PostMapping("/vnpay/create/{orderId}")
  public PaymentUrlResponse createVnPayUrl(@PathVariable Long orderId, HttpServletRequest request) {
    OrderInfo order = orders.getOrder(orderId);
    requireSelectedGateway(order, "VNPAY");
    String ip = request.getHeader("X-Forwarded-For");
    if (ip == null || ip.isBlank()) ip = request.getRemoteAddr();
    String url = vnPay.buildPaymentUrl(order.code(), order.total(), ip);
    return new PaymentUrlResponse(url);
  }

  public record MomoPaymentResponse(String orderCode, BigDecimal amount, String momoOrderId, String payUrl, String qrCodeUrl,
                                    String deeplink, String message) {}

  /** Create a MoMo wallet transaction and return the vendor-provided QR URL to the browser. */
  @PostMapping("/momo/create/{orderId}")
  public MomoPaymentResponse createMomoPayment(@PathVariable Long orderId) {
    OrderInfo order = orders.getOrder(orderId);
    requireSelectedGateway(order, "MOMO");
    MomoService.CreatedPayment payment = momo.create(order.code(), order.total());
    return new MomoPaymentResponse(payment.orderCode(), order.total(), payment.momoOrderId(), payment.payUrl(),
        payment.qrCodeUrl(), payment.deeplink(), payment.message());
  }

  /** Public webhook: no JWT is expected from MoMo, so its HMAC and the expected amount are mandatory. */
  @PostMapping("/momo/ipn")
  public org.springframework.http.ResponseEntity<Void> momoIpn(@RequestBody Map<String, Object> body) {
    try {
      if (!momo.verifyIpn(body)) return org.springframework.http.ResponseEntity.badRequest().build();
      if (momo.succeeded(body)) {
        String orderCode = momo.orderCodeFrom(body);
        BigDecimal amount = momo.amountFrom(body);
        OrderInfo order = orders.getOrderByCode(orderCode);
        if (order.total().compareTo(amount) != 0) return org.springframework.http.ResponseEntity.badRequest().build();
        orders.markPaidGateway(order.code(), "MOMO", amount);
      } else {
        orders.cancelUnpaidGatewayOrder(momo.orderCodeFrom(body));
      }
      // MoMo retries delivery on non-2xx; a valid failed/cancelled payment is still acknowledged.
      return org.springframework.http.ResponseEntity.noContent().build();
    } catch (RuntimeException ex) {
      return org.springframework.http.ResponseEntity.status(502).build();
    }
  }

  public record ZaloPayPaymentResponse(String orderCode, BigDecimal amount, String appTransId, String payUrl,
                                       String qrCodeData, String deeplink, String message) {}

  @PostMapping("/zalopay/create/{orderId}")
  public ZaloPayPaymentResponse createZaloPayPayment(@PathVariable Long orderId) {
    OrderInfo order = orders.getOrder(orderId);
    requireSelectedGateway(order, "ZALOPAY");
    ZaloPayService.CreatedPayment payment = zaloPay.create(order.code(), order.total());
    return new ZaloPayPaymentResponse(order.code(), order.total(), payment.appTransId(), payment.orderUrl(),
        payment.qrCode(), payment.deeplink(), payment.message());
  }

  /** ZaloPay requires a JSON acknowledgement; payment is trusted only after key2 HMAC verification. */
  @PostMapping("/zalopay/callback")
  public Map<String, Object> zaloPayCallback(@RequestBody Map<String, Object> body) {
    try {
      ZaloPayService.Callback callback = zaloPay.callback(body);
      OrderInfo order = orders.getOrderByCode(callback.orderCode());
      if (order.total().compareTo(callback.amount()) != 0) return Map.of("return_code", -1, "return_message", "Số tiền không khớp");
      orders.markPaidGateway(order.code(), "ZALOPAY", callback.amount());
      return Map.of("return_code", 1, "return_message", "success");
    } catch (RuntimeException ex) {
      return Map.of("return_code", -1, "return_message", "invalid callback");
    }
  }

  /**
   * IPN (server-to-server) — cấu hình URL công khai của endpoint này trên trang quản trị merchant
   * VNPay. Đây là nguồn xác nhận thanh toán đáng tin cậy duy nhất; vnp_ReturnUrl (khách được
   * chuyển hướng trình duyệt về) chỉ để hiển thị UI, KHÔNG dùng để xác nhận đã thanh toán vì khách
   * có thể tự sửa URL. Lưu ý: khi chạy ở máy cá nhân (localhost) VNPay sẽ không gọi được IPN này vì
   * không có địa chỉ public — cần deploy lên server có domain/IP public thì IPN mới hoạt động.
   */
  @GetMapping("/vnpay/ipn")
  public Map<String, String> vnpayIpn(@RequestParam Map<String, String> allParams) {
    Map<String, String> response = new LinkedHashMap<>();
    if (!vnPay.verifySignature(allParams)) {
      response.put("RspCode", "97");
      response.put("Message", "Invalid signature");
      return response;
    }
    String txnRef = allParams.get("vnp_TxnRef");
    String responseCode = allParams.get("vnp_ResponseCode");
    String amountRaw = allParams.get("vnp_Amount");
    if (txnRef == null || amountRaw == null) {
      response.put("RspCode", "99");
      response.put("Message", "Missing params");
      return response;
    }
    try {
      if ("00".equals(responseCode)) {
        BigDecimal amount = new BigDecimal(amountRaw).divide(BigDecimal.valueOf(100));
        orders.markPaidGateway(txnRef, "VNPAY", amount);
      }
      response.put("RspCode", "00");
      response.put("Message", "Confirm Success");
    } catch (HttpClientErrorException.NotFound e) {
      response.put("RspCode", "01");
      response.put("Message", "Order not found");
    }
    return response;
  }

  /**
   * Trang khách hàng (FE) gọi khi VNPay redirect trình duyệt khách về, để hỏi backend "đã thanh
   * toán thật chưa" (có kiểm chữ ký) trước khi hiển thị "thành công"/"thất bại" — không tin trực
   * tiếp vào query string trên URL vì khách có thể tự sửa.
   */
  @GetMapping("/vnpay/verify")
  public Map<String, Object> verifyReturn(@RequestParam Map<String, String> allParams) {
    Map<String, Object> result = new LinkedHashMap<>();
    boolean valid = vnPay.verifySignature(allParams);
    String orderCode = allParams.get("vnp_TxnRef");
    boolean success = valid && "00".equals(allParams.get("vnp_ResponseCode"));
    boolean paid = false;
    // Sandbox accounts do not always have an IPN URL registered in the merchant portal.
    // A signed browser return is a safe recovery path for testing: re-check the total
    // with order-service before marking it paid. Production IPN remains idempotent and
    // will simply find an already-paid order if it arrives afterwards.
    if (success && orderCode != null && allParams.get("vnp_Amount") != null) {
      try {
        BigDecimal amount = new BigDecimal(allParams.get("vnp_Amount")).divide(BigDecimal.valueOf(100));
        OrderInfo order = orders.getOrderByCode(orderCode);
        if (order.total().compareTo(amount) == 0) {
          orders.markPaidGateway(order.code(), "VNPAY", amount);
          paid = true;
        }
      } catch (RuntimeException ignored) {
        // Do not claim payment if order lookup, amount validation, or gateway update failed.
      }
    } else if (valid && orderCode != null) {
      // Chỉ URL có chữ ký hợp lệ mới được phép hủy đơn; tránh người ngoài hủy bằng mã đơn.
      try {
        orders.cancelUnpaidGatewayOrder(orderCode);
      } catch (RuntimeException ignored) {
        // Giao diện vẫn báo giao dịch thất bại nếu order-service tạm thời chưa phản hồi.
      }
    }
    result.put("valid", valid);
    result.put("success", success && paid);
    result.put("orderCode", orderCode);
    return result;
  }

  /** A payment URL/QR must always match the method selected when the order was created. */
  private void requireSelectedGateway(OrderInfo order, String expectedMethod) {
    if (!expectedMethod.equalsIgnoreCase(order.paymentMethod())) {
      throw new IllegalStateException("Đơn này được chọn thanh toán "
          + displayMethod(order.paymentMethod()) + ", không thể khởi tạo " + displayMethod(expectedMethod));
    }
    if ("PAID".equalsIgnoreCase(order.paymentStatus())) {
      throw new IllegalStateException("Đơn này đã được thanh toán");
    }
  }

  private String displayMethod(String method) {
    if ("VNPAY".equalsIgnoreCase(method)) return "VNPay";
    if ("MOMO".equalsIgnoreCase(method)) return "MoMo";
    if ("ZALOPAY".equalsIgnoreCase(method)) return "ZaloPay";
    return method == null ? "phương thức khác" : method;
  }
}
