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
    this.tmnCode = tmnCode;
    this.hashSecret = hashSecret;
    this.payUrl = payUrl;
    this.returnUrl = returnUrl;
  }

  public boolean isConfigured() {
    return tmnCode != null && !tmnCode.isBlank() && hashSecret != null && !hashSecret.isBlank();
  }

  /** Tạo URL để redirect khách sang trang thanh toán VNPay. amount tính bằng VNĐ (không nhân 100 trước). */
  public String buildPaymentUrl(String orderCode, BigDecimal amount, String clientIp) {
    if (!isConfigured()) {
      throw new IllegalStateException("Chưa cấu hình VNPay (thiếu VNPAY_TMN_CODE/VNPAY_HASH_SECRET)");
    }
    String createDate = ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"))
        .format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));

    TreeMap<String, String> params = new TreeMap<>();
    params.put("vnp_Version", "2.1.0");
    params.put("vnp_Command", "pay");
    params.put("vnp_TmnCode", tmnCode);
    params.put("vnp_Amount", String.valueOf(amount.multiply(new BigDecimal(100)).longValue()));
    params.put("vnp_CurrCode", "VND");
    params.put("vnp_TxnRef", orderCode);
    params.put("vnp_OrderInfo", "Thanh toan don hang " + orderCode);
    params.put("vnp_OrderType", "other");
    params.put("vnp_Locale", "vn");
    params.put("vnp_ReturnUrl", returnUrl);
    params.put("vnp_IpAddr", (clientIp == null || clientIp.isBlank()) ? "127.0.0.1" : clientIp);
    params.put("vnp_CreateDate", createDate);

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
