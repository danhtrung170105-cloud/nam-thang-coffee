package vn.namthang.payment.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpStatusCodeException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {
  // FIX (log Render trống trơn khi thanh toán lỗi): trước đây các handler dưới đây chỉ trả lỗi
  // về cho khách, không ghi log gì — nên không có cách nào biết trên server thật sự đã xảy ra
  // chuyện gì (gọi nhầm URL, ZaloPay/VNPay từ chối, order-service báo lỗi...). Ghi log đầy đủ ở
  // mọi handler bên dưới.
  private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
  public ResponseEntity<Map<String, String>> badRequest(RuntimeException ex) {
    log.warn("400 tra ve cho khach: {}", ex.getMessage());
    return ResponseEntity.badRequest().body(body(ex.getMessage()));
  }

  /** Lỗi trả về từ order-service qua RestClient (vd không tìm thấy đơn) — chuyển tiếp nguyên message + status. */
  @ExceptionHandler(HttpStatusCodeException.class)
  public ResponseEntity<Map<String, String>> upstream(HttpStatusCodeException ex) {
    // Log NGUYÊN VĂN status + body thô trả về từ nơi vừa gọi (order-service nội bộ, hoặc cổng
    // thanh toán bên ngoài như ZaloPay) TRƯỚC khi rút gọn message cho khách — đây chính là chỗ
    // duy nhất còn biết được request thật sự đã đi tới đâu và bị từ chối ra sao.
    log.error("Loi tu upstream: status={} body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
    String message = ex.getResponseBodyAsString();
    try {
      var node = new com.fasterxml.jackson.databind.ObjectMapper().readTree(message);
      if (node.has("message")) message = node.get("message").asText();
    } catch (Exception ignored) { }
    return ResponseEntity.status(ex.getStatusCode()).body(body(message == null || message.isBlank() ? "Lỗi khi gọi order-service" : message));
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<Map<String, String>> generic(Exception ex) {
    log.error("Loi khong xac dinh ({}): {}", ex.getClass().getName(), ex.getMessage(), ex);
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body("Đã xảy ra lỗi: " + ex.getMessage()));
  }

  private Map<String, String> body(String message) {
    Map<String, String> m = new LinkedHashMap<>();
    m.put("message", message);
    return m;
  }
}
