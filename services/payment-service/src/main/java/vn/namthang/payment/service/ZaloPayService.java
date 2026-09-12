package vn.namthang.payment.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

/** ZaloPay create + callback verification; payment state remains owned by order-service. */
@Service
public class ZaloPayService {
  private final String endpoint;
  private final String appId;
  private final String key1;
  private final String key2;
  private final String callbackUrl;
  private final String redirectUrl;
  private final ObjectMapper json;

  public ZaloPayService(
      @Value("${zalopay.endpoint:https://sb-openapi.zalopay.vn/api}") String endpoint,
      @Value("${zalopay.app-id:}") String appId,
      @Value("${zalopay.key1:}") String key1,
      @Value("${zalopay.key2:}") String key2,
      @Value("${zalopay.callback-url:}") String callbackUrl,
      @Value("${zalopay.redirect-url:}") String redirectUrl,
      ObjectMapper json) {
    this.endpoint = endpoint;
    this.appId = appId;
    this.key1 = key1;
    this.key2 = key2;
    this.callbackUrl = callbackUrl;
    this.redirectUrl = redirectUrl;
    this.json = json;
  }

  public boolean isConfigured() {
    return !appId.isBlank() && !key1.isBlank() && !key2.isBlank()
        && !callbackUrl.isBlank() && !redirectUrl.isBlank();
  }

  public record CreatedPayment(String orderCode, String appTransId, String orderUrl, String qrCode,
                               String deeplink, String message) {}

  public CreatedPayment create(String orderCode, BigDecimal amount) {
    if (!isConfigured()) throw new IllegalStateException("Chưa cấu hình ZaloPay (thiếu ZALOPAY_APP_ID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_CALLBACK_URL hoặc ZALOPAY_REDIRECT_URL)");
    long appTime = Instant.now().toEpochMilli();
    String date = DateTimeFormatter.ofPattern("yyMMdd").withZone(ZoneId.of("Asia/Ho_Chi_Minh"))
        .format(Instant.ofEpochMilli(appTime));
    String appTransId = date + "_" + orderCode + "_" + (appTime % 1_000_000);
    String embedData = "{\"redirecturl\":\"" + redirectUrl + "\"}";
    String item = "[]";
    String appUser = "guest";
    String amountText = String.valueOf(amount.longValueExact());
    String signingData = appId + "|" + appTransId + "|" + appUser + "|" + amountText + "|" + appTime + "|" + embedData + "|" + item;

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("app_id", Integer.parseInt(appId));
    body.put("app_user", appUser);
    body.put("app_trans_id", appTransId);
    body.put("app_time", appTime);
    body.put("amount", amount.longValueExact());
    body.put("description", "Nam Thang Coffee - don " + orderCode);
    body.put("callback_url", callbackUrl);
    body.put("item", item);
    body.put("embed_data", embedData);
    body.put("bank_code", "");
    body.put("mac", hmacSha256(signingData, key1));

    @SuppressWarnings("unchecked")
    Map<String, Object> response = RestClient.create(endpoint).post().uri("/v2/create")
        .body(body).retrieve().body(Map.class);
    if (response == null || code(response.get("return_code")) != 1) {
      throw new IllegalArgumentException(text(response, "return_message", "ZaloPay không tạo được giao dịch"));
    }
    return new CreatedPayment(orderCode, appTransId, text(response, "order_url", ""), text(response, "qr_code", ""),
        text(response, "zp_trans_token", ""), text(response, "return_message", ""));
  }

  /** Callback carries a JSON string and an HMAC made with key2. */
  public Callback callback(Map<String, Object> body) {
    String data = text(body, "data", "");
    String mac = text(body, "mac", "");
    if (data.isBlank() || mac.isBlank() || !hmacSha256(data, key2).equalsIgnoreCase(mac)) {
      throw new IllegalArgumentException("Chữ ký callback ZaloPay không hợp lệ");
    }
    try {
      Map<String, Object> payload = json.readValue(data, new TypeReference<>() {});
      String appTransId = text(payload, "app_trans_id", "");
      String orderCode = orderCodeFrom(appTransId);
      BigDecimal amount = new BigDecimal(text(payload, "amount", "0"));
      return new Callback(orderCode, amount);
    } catch (Exception e) {
      throw new IllegalArgumentException("Callback ZaloPay không hợp lệ", e);
    }
  }

  public record Callback(String orderCode, BigDecimal amount) {}

  private static String orderCodeFrom(String appTransId) {
    int first = appTransId.indexOf('_');
    int last = appTransId.lastIndexOf('_');
    if (first < 0 || last <= first + 1) throw new IllegalArgumentException("Mã giao dịch ZaloPay không hợp lệ");
    return appTransId.substring(first + 1, last);
  }

  private static int code(Object value) { return value instanceof Number n ? n.intValue() : Integer.parseInt(String.valueOf(value)); }
  private static String text(Map<String, Object> source, String key, String fallback) {
    if (source == null || source.get(key) == null) return fallback;
    return String.valueOf(source.get(key));
  }
  private static String hmacSha256(String value, String key) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      byte[] hash = mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
      StringBuilder result = new StringBuilder(hash.length * 2);
      for (byte b : hash) result.append(String.format("%02x", b));
      return result.toString();
    } catch (Exception e) { throw new IllegalStateException("Không tạo được chữ ký ZaloPay", e); }
  }
}
