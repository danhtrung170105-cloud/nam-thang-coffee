package vn.namthang.payment.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;

/** ZaloPay create + callback verification; payment state remains owned by order-service. */
@Service
public class ZaloPayService {
  // FIX (tạo giao dịch ZaloPay lỗi âm thầm, log Render trống trơn): trước đây create() không
  // log gì cả — khi ZaloPay (hoặc do ZALOPAY_ENDPOINT cấu hình sai trỏ nhầm sang service khác
  // của chính hệ thống) trả về lỗi, log chỉ thấy dòng khởi động service, không có gì để biết
  // đã gọi tới đâu và vì sao lỗi. Log rõ URL thực sự gọi tới + response/exception thật.
  private static final Logger log = LoggerFactory.getLogger(ZaloPayService.class);
  private final String endpoint;
  private final String appId;
  private final String key1;
  private final String key2;
  private final String callbackUrl;
  private final String redirectUrl;
  private final ObjectMapper json;

  public ZaloPayService(
      @Value("${zalopay.endpoint:https://sb-openapi.zalopay.vn}") String endpoint,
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
    if (!isConfigured()) {
      log.warn("ZaloPay.create({}): thieu cau hinh (ZALOPAY_APP_ID/KEY1/KEY2/CALLBACK_URL/REDIRECT_URL)", orderCode);
      throw new IllegalStateException("Chưa cấu hình ZaloPay (thiếu ZALOPAY_APP_ID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_CALLBACK_URL hoặc ZALOPAY_REDIRECT_URL)");
    }
    long appTime = Instant.now().toEpochMilli();
    String date = DateTimeFormatter.ofPattern("yyMMdd").withZone(ZoneId.of("Asia/Ho_Chi_Minh"))
        .format(Instant.ofEpochMilli(appTime));
    String appTransId = date + "_" + orderCode + "_" + (appTime % 1_000_000);
    String embedData = "{\"redirecturl\":\"" + redirectUrl + "\"}";
    String item = "[]";
    String appUser = "guest";
    String amountText = String.valueOf(amount.longValueExact());
    String signingData = appId + "|" + appTransId + "|" + appUser + "|" + amountText + "|" + appTime + "|" + embedData + "|" + item;

    // ZaloPay's create API accepts form data. Sending JSON to the old `/api/v2/create`
    // address returns a body without return_code, which used to surface as "null".
    MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
    body.add("app_id", appId);
    body.add("app_user", appUser);
    body.add("app_trans_id", appTransId);
    body.add("app_time", String.valueOf(appTime));
    body.add("amount", amountText);
    body.add("description", "Nam Thang Coffee - don " + orderCode);
    body.add("callback_url", callbackUrl);
    body.add("item", item);
    body.add("embed_data", embedData);
    body.add("bank_code", "");
    body.add("mac", hmacSha256(signingData, key1));

    String url = createUrl();
    log.info("ZaloPay.create({}): goi POST {} (endpoint cau hinh: {})", orderCode, url, endpoint);
    Map<String, Object> response;
    try {
      @SuppressWarnings("unchecked")
      Map<String, Object> body2 = RestClient.create().post().uri(url)
          .contentType(MediaType.APPLICATION_FORM_URLENCODED)
          .body(body).retrieve().body(Map.class);
      response = body2;
    } catch (RuntimeException ex) {
      // Log NGUYÊN VĂN lỗi mạng/HTTP thật (vd: gọi nhầm sang 1 service khác của chính hệ thống
      // do ZALOPAY_ENDPOINT cấu hình sai sẽ lộ ra ngay ở đây — trước đây lỗi này bị nuốt hoàn
      // toàn, log Render không có gì ngoài dòng khởi động service).
      log.error("ZaloPay.create({}): loi khi goi {} - {}: {}", orderCode, url, ex.getClass().getSimpleName(), ex.getMessage());
      throw ex;
    }
    log.info("ZaloPay.create({}): phan hoi return_code={} return_message={}", orderCode,
        response == null ? null : response.get("return_code"), response == null ? null : response.get("return_message"));
    if (response == null || response.get("return_code") == null) {
      throw new IllegalArgumentException(text(response, "return_message", text(response, "message", "ZaloPay phản hồi không hợp lệ")));
    }
    if (code(response.get("return_code")) != 1) {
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

  private String createUrl() {
    String normalized = endpoint == null ? "" : endpoint.trim().replaceAll("/+$", "");
    // Keep existing Render configuration compatible: an older guide used the `/api`
    // base URL, while the create route itself is `/v2/create` at the host root.
    if (normalized.endsWith("/api")) normalized = normalized.substring(0, normalized.length() - 4);
    return normalized.endsWith("/v2/create") ? normalized : normalized + "/v2/create";
  }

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
