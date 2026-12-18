package vn.namthang.payment.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Iterator;
import java.util.Map;
import java.util.TreeMap;

/**
 * Port y hệt bản gốc (vn.namthang.service.VnPayService) — không đổi 1 dòng logic, chỉ đổi
 * package. Tích hợp cổng VNPay (API v2.1.0 — vpcpay). Cần điền vnp_TmnCode + vnp_HashSecret
 * thật vào biến môi trường VNPAY_TMN_CODE / VNPAY_HASH_SECRET thì mới tạo được link thanh
 * toán thật — đăng ký tài khoản sandbox miễn phí tại https://sandbox.vnpayment.vn/devreg/
 * để lấy 2 giá trị này trước. Nếu chưa cấu hình, phần còn lại của hệ thống vẫn chạy bình
 * thường, chỉ riêng nút "Thanh toán VNPay" sẽ báo lỗi rõ ràng thay vì tạo link sai.
 */
@Service
public class VnPayService {
  private final String tmnCode;
  private final String hashSecret;
  private final String payUrl;
  private final String returnUrl;

  public VnPayService(
      @Value("${vnpay.tmn-code:}") String tmnCode,
      @Value("${vnpay.hash-secret:}") String hashSecret,
      @Value("${vnpay.pay-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}") String payUrl,
      @Value("${vnpay.return-url:http://localhost:5173/vnpay-return}") String returnUrl) {
    // .env soạn trên Windows hay dính khoảng trắng/\r ở cuối dòng -> chữ ký sai (mã 70).
    this.tmnCode = tmnCode == null ? "" : tmnCode.trim();
    this.hashSecret = hashSecret == null ? "" : hashSecret.trim();
    this.payUrl = payUrl == null ? "" : payUrl.trim();
    this.returnUrl = returnUrl == null ? "" : returnUrl.trim();
  }

  public boolean isConfigured() {
    return tmnCode != null && !tmnCode.isBlank() && hashSecret != null && !hashSecret.isBlank();
  }

  /** Tạo URL để redirect khách sang trang thanh toán VNPay. amount tính bằng VNĐ (không nhân 100 trước). */
  public String buildPaymentUrl(String orderCode, BigDecimal amount, String clientIp) {
    return buildPaymentUrl(orderCode, amount, clientIp, null);
  }

  /**
   * @param returnUrlOverride địa chỉ trang /vnpay-return của chính frontend khách đang mở
   *     (vd http://192.168.1.5:5180/vnpay-return khi quét QR bằng điện thoại). Null -> dùng
   *     VNPAY_RETURN_URL. Trước đây luôn dùng cố định localhost nên điện thoại thanh toán xong
   *     bị đưa về "localhost" của chính điện thoại -> không mở được trang kết quả.
   */
  public String buildPaymentUrl(String orderCode, BigDecimal amount, String clientIp, String returnUrlOverride) {
    if (!isConfigured()) {
      throw new IllegalStateException("Chưa cấu hình VNPay: điền VNPAY_TMN_CODE và VNPAY_HASH_SECRET "
          + "(lấy từ email đăng ký sandbox VNPay) vào file .env rồi khởi động lại payment-service");
    }
    if (amount == null || amount.signum() <= 0) {
      throw new IllegalStateException("Số tiền thanh toán không hợp lệ");
    }
    ZonedDateTime now = ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
    DateTimeFormatter vnpFormat = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    String createDate = now.format(vnpFormat);
    // vnp_ExpireDate là tham số BẮT BUỘC của API 2.1.0 — thiếu thì sandbox báo
    // "Dữ liệu gửi sang không đúng định dạng". Khớp với ONLINE_PAYMENT_TIMEOUT (15 phút) ở order-service.
    String expireDate = now.plusMinutes(15).format(vnpFormat);

    TreeMap<String, String> params = new TreeMap<>();
    params.put("vnp_Version", "2.1.0");
    params.put("vnp_Command", "pay");
    params.put("vnp_TmnCode", tmnCode);
    params.put("vnp_Amount", amount.multiply(BigDecimal.valueOf(100)).setScale(0, java.math.RoundingMode.HALF_UP).toPlainString());
    params.put("vnp_CurrCode", "VND");
    params.put("vnp_TxnRef", orderCode);
    params.put("vnp_OrderInfo", "Thanh toan don hang " + orderCode);
    params.put("vnp_OrderType", "other");
    params.put("vnp_Locale", "vn");
    params.put("vnp_ReturnUrl", (returnUrlOverride == null || returnUrlOverride.isBlank()) ? returnUrl : returnUrlOverride);
    params.put("vnp_IpAddr", normalizeIp(clientIp));
    params.put("vnp_CreateDate", createDate);
    params.put("vnp_ExpireDate", expireDate);

    StringBuilder hashData = new StringBuilder();
    StringBuilder query = new StringBuilder();
    Iterator<Map.Entry<String, String>> it = params.entrySet().iterator();
    while (it.hasNext()) {
      Map.Entry<String, String> entry = it.next();
      String key = entry.getKey();
      String value = entry.getValue();
      if (value == null || value.isEmpty()) continue;
      hashData.append(key).append('=').append(URLEncoder.encode(value, StandardCharsets.US_ASCII));
      query.append(URLEncoder.encode(key, StandardCharsets.US_ASCII)).append('=')
          .append(URLEncoder.encode(value, StandardCharsets.US_ASCII));
      if (it.hasNext()) {
        hashData.append('&');
        query.append('&');
      }
    }

    String secureHash = hmacSha512(hashSecret, hashData.toString());
    query.append("&vnp_SecureHash=").append(secureHash);
    return payUrl + "?" + query;
  }

  /**
   * Sau nginx + Kong, X-Forwarded-For có dạng "ip-khach, ip-nginx" (nhiều IP, có dấu phẩy) hoặc
   * IPv6 "0:0:0:0:0:0:0:1" — VNPay từ chối vnp_IpAddr dạng này. Chỉ lấy IP đầu tiên, IPv4 hợp lệ.
   */
  static String normalizeIp(String raw) {
    if (raw == null) return "127.0.0.1";
    String ip = raw.split(",")[0].trim();
    if (ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return ip;
    if (ip.startsWith("::ffff:") && ip.substring(7).matches("\\d{1,3}(\\.\\d{1,3}){3}")) return ip.substring(7);
    return "127.0.0.1";
  }

  /** Xác thực chữ ký khi VNPay gọi IPN/return — bắt buộc phải kiểm tra để tránh giả mạo "đã thanh toán". */
  public boolean verifySignature(Map<String, String> params) {
    if (!isConfigured()) return false;
    String receivedHash = params.get("vnp_SecureHash");
    if (receivedHash == null || receivedHash.isBlank()) return false;

    TreeMap<String, String> sorted = new TreeMap<>();
    params.forEach((k, v) -> {
      if (!"vnp_SecureHash".equals(k) && !"vnp_SecureHashType".equals(k) && v != null && !v.isEmpty()) {
        sorted.put(k, v);
      }
    });

    StringBuilder hashData = new StringBuilder();
    Iterator<Map.Entry<String, String>> it = sorted.entrySet().iterator();
    while (it.hasNext()) {
      Map.Entry<String, String> entry = it.next();
      hashData.append(entry.getKey()).append('=').append(URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII));
      if (it.hasNext()) hashData.append('&');
    }
    String computed = hmacSha512(hashSecret, hashData.toString());
    return computed.equalsIgnoreCase(receivedHash);
  }

  private String hmacSha512(String key, String data) {
    try {
      Mac hmac = Mac.getInstance("HmacSHA512");
      hmac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
      byte[] bytes = hmac.doFinal(data.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder();
      for (byte b : bytes) sb.append(String.format("%02x", b));
      return sb.toString();
    } catch (Exception e) {
      throw new IllegalStateException("Không tạo được chữ ký VNPay", e);
    }
  }
}
