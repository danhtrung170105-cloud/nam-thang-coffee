package vn.namthang.payment.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * MoMo payment-link/QR integration.  This service deliberately keeps no payment
 * secret or state in the browser: the QR is created server-side and the IPN
 * signature is verified before Order Service is told that an order was paid.
 */
@Service
public class MomoService {
  private final String endpoint;
  private final String partnerCode;
  private final String accessKey;
  private final String secretKey;
  private final String ipnUrl;
  private final String redirectUrl;

  public MomoService(
      @Value("${momo.endpoint:https://test-payment.momo.vn/v2/gateway/api/create}") String endpoint,
      @Value("${momo.partner-code:}") String partnerCode,
      @Value("${momo.access-key:}") String accessKey,
      @Value("${momo.secret-key:}") String secretKey,
      @Value("${momo.ipn-url:}") String ipnUrl,
      @Value("${momo.redirect-url:}") String redirectUrl) {
    this.endpoint = endpoint;
    this.partnerCode = partnerCode;
    this.accessKey = accessKey;
    this.secretKey = secretKey;
    this.ipnUrl = ipnUrl;
    this.redirectUrl = redirectUrl;
  }

  public boolean isConfigured() {
    return !partnerCode.isBlank() && !accessKey.isBlank() && !secretKey.isBlank()
        && !ipnUrl.isBlank() && !redirectUrl.isBlank();
  }

  public record CreatedPayment(String momoOrderId, String orderCode, String payUrl, String qrCodeUrl,
                               String deeplink, String message) {}

  @JsonIgnoreProperties(ignoreUnknown = true)
  private record MomoCreateResponse(Integer resultCode, String message, String payUrl,
                                    String qrCodeUrl, String deeplink) {}

  public CreatedPayment create(String orderCode, BigDecimal amount) {
    if (!isConfigured()) {
      throw new IllegalStateException("Chưa cấu hình MoMo (thiếu MOMO_PARTNER_CODE, MOMO_ACCESS_KEY, MOMO_SECRET_KEY, MOMO_IPN_URL hoặc MOMO_REDIRECT_URL)");
    }
    String requestId = UUID.randomUUID().toString();
    // A new gateway reference makes a cancelled scan retryable, while extraData retains
    // the immutable Nam Tháng order code that must be marked paid when IPN arrives.
    String momoOrderId = orderCode + "-" + Instant.now().toEpochMilli();
    String orderInfo = "Thanh toan don hang " + orderCode;
    String extraData = Base64.getEncoder().encodeToString(("{\"orderCode\":\"" + orderCode + "\"}")
        .getBytes(StandardCharsets.UTF_8));
    String requestType = "captureWallet";

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("partnerCode", partnerCode);
    body.put("partnerName", "Nam Thang Coffee");
    body.put("storeId", "NamThangCoffee");
    body.put("requestId", requestId);
    body.put("amount", amount.longValueExact());
    body.put("orderId", momoOrderId);
    body.put("orderInfo", orderInfo);
    body.put("redirectUrl", redirectUrl);
    body.put("ipnUrl", ipnUrl);
    body.put("requestType", requestType);
    body.put("extraData", extraData);
    body.put("lang", "vi");
    body.put("autoCapture", true);
    body.put("signature", signCreate(amount, extraData, momoOrderId, orderInfo, requestId, requestType));

    MomoCreateResponse response = RestClient.create(endpoint).post().body(body).retrieve().body(MomoCreateResponse.class);
    if (response == null || response.resultCode() == null || response.resultCode() != 0) {
      String message = response == null || response.message() == null ? "MoMo không tạo được giao dịch" : response.message();
      throw new IllegalArgumentException(message);
    }
    return new CreatedPayment(momoOrderId, orderCode, response.payUrl(), response.qrCodeUrl(), response.deeplink(), response.message());
  }

  /** Verify the exact MoMo v2 IPN payload before trusting its result. */
  public boolean verifyIpn(Map<String, Object> body) {
    if (!isConfigured()) return false;
    String received = text(body, "signature");
    if (received.isBlank()) return false;
    String raw = "accessKey=" + accessKey
        + "&amount=" + text(body, "amount")
        + "&extraData=" + text(body, "extraData")
        + "&message=" + text(body, "message")
        + "&orderId=" + text(body, "orderId")
        + "&orderInfo=" + text(body, "orderInfo")
        + "&orderType=" + text(body, "orderType")
        + "&partnerCode=" + text(body, "partnerCode")
        + "&payType=" + text(body, "payType")
        + "&requestId=" + text(body, "requestId")
        + "&responseTime=" + text(body, "responseTime")
        + "&resultCode=" + text(body, "resultCode")
        + "&transId=" + text(body, "transId");
    return hmacSha256(secretKey, raw).equalsIgnoreCase(received);
  }

  public String orderCodeFrom(Map<String, Object> body) {
    try {
      String json = new String(Base64.getDecoder().decode(text(body, "extraData")), StandardCharsets.UTF_8);
      int start = json.indexOf("\"orderCode\":\"");
      if (start >= 0) {
        start += "\"orderCode\":\"".length();
        int end = json.indexOf('"', start);
        if (end > start) return json.substring(start, end);
      }
    } catch (IllegalArgumentException ignored) { }
    String gatewayId = text(body, "orderId");
    int lastDash = gatewayId.lastIndexOf('-');
    return lastDash > 0 ? gatewayId.substring(0, lastDash) : gatewayId;
  }

  public BigDecimal amountFrom(Map<String, Object> body) {
    return new BigDecimal(text(body, "amount"));
  }

  public boolean succeeded(Map<String, Object> body) { return "0".equals(text(body, "resultCode")); }

  private String signCreate(BigDecimal amount, String extraData, String orderId, String orderInfo,
                            String requestId, String requestType) {
    String raw = "accessKey=" + accessKey + "&amount=" + amount.longValueExact()
        + "&extraData=" + extraData + "&ipnUrl=" + ipnUrl + "&orderId=" + orderId
        + "&orderInfo=" + orderInfo + "&partnerCode=" + partnerCode + "&redirectUrl=" + redirectUrl
        + "&requestId=" + requestId + "&requestType=" + requestType;
    return hmacSha256(secretKey, raw);
  }

  private static String text(Map<String, Object> body, String key) {
    Object value = body.get(key);
    return value == null ? "" : String.valueOf(value);
  }

  private static String hmacSha256(String key, String data) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
      StringBuilder result = new StringBuilder(hash.length * 2);
      for (byte b : hash) result.append(String.format("%02x", b));
      return result.toString();
    } catch (Exception e) {
      throw new IllegalStateException("Không tạo được chữ ký MoMo", e);
    }
  }
}
