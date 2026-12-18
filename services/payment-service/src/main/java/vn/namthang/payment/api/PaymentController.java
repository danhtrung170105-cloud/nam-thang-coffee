package vn.namthang.payment.api;

import jakarta.servlet.http.HttpServletRequest;
import vn.namthang.payment.service.OrderClient;
import vn.namthang.payment.service.OrderClient.OrderInfo;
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
  private final OrderClient orders;
  private final boolean returnUrlFromOrigin;

  public PaymentController(VnPayService vnPay, OrderClient orders,
      @org.springframework.beans.factory.annotation.Value("${vnpay.return-url-from-origin:false}") boolean returnUrlFromOrigin) {
    this.vnPay = vnPay;
    this.orders = orders;
    this.returnUrlFromOrigin = returnUrlFromOrigin;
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
    if (ip == null || ip.isBlank()) ip = request.getHeader("X-Real-IP");
    if (ip == null || ip.isBlank()) ip = request.getRemoteAddr();
    String url = vnPay.buildPaymentUrl(order.code(), order.total(), ip, returnUrlFromOrigin(request));
    return new PaymentUrlResponse(url);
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
      if ("00".equals(responseCode) && "00".equals(allParams.get("vnp_TransactionStatus"))) {
        BigDecimal amount = new BigDecimal(amountRaw).divide(BigDecimal.valueOf(100));
        OrderInfo order = orders.getOrderByCode(txnRef);
        if (amount.compareTo(order.total()) != 0 || !"VNPAY".equals(order.paymentMethod())) {
          return Map.of("RspCode", "04", "Message", "Invalid amount or payment method");
        }
        orders.markPaidGateway(txnRef, "VNPAY", amount);
      }
      response.put("RspCode", "00");
      response.put("Message", "Confirm Success");
    } catch (HttpClientErrorException.NotFound e) {
      response.put("RspCode", "01");
      response.put("Message", "Order not found");
    } catch (RuntimeException e) {
      response.put("RspCode", "99");
      response.put("Message", "Payment could not be confirmed");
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
    boolean success = valid && "00".equals(allParams.get("vnp_ResponseCode"))
        && "00".equals(allParams.get("vnp_TransactionStatus"));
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

  /**
   * Trả khách về đúng địa chỉ frontend họ đang dùng (localhost, IP LAN khi quét QR, hay domain
   * Vercel). Chỉ nhận Origin dạng http(s)://host[:port] hợp lệ; không có thì dùng VNPAY_RETURN_URL.
   */
  private String returnUrlFromOrigin(HttpServletRequest request) {
    // Mặc định TẮT: VNPay kiểm tra vnp_ReturnUrl theo website đã đăng ký với mã TMN; đổi domain
    // trả về sẽ bị báo "Website này chưa được phê duyệt". Luôn dùng VNPAY_RETURN_URL đã đăng ký.
    if (!returnUrlFromOrigin) return null;
    String origin = request.getHeader("Origin");
    if (origin == null || origin.isBlank() || "null".equals(origin)) return null;
    origin = origin.trim();
    if (!origin.matches("https?://[A-Za-z0-9.\\-\\[\\]:]+")) return null;
    return origin.replaceAll("/+$", "") + "/vnpay-return";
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
    if ("CANCELLED".equalsIgnoreCase(order.status()) || "COMPLETED".equalsIgnoreCase(order.status())) {
      throw new IllegalStateException("Đơn này đã kết thúc, không thể khởi tạo thanh toán");
    }
  }

  private String displayMethod(String method) {
    if ("VNPAY".equalsIgnoreCase(method)) return "VNPay";
    return method == null ? "phương thức khác" : method;
  }
}
