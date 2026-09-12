package vn.namthang.payment.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpStatusCodeException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
  public ResponseEntity<Map<String, String>> badRequest(RuntimeException ex) {
    return ResponseEntity.badRequest().body(body(ex.getMessage()));
  }

  /** Lỗi trả về từ order-service qua RestClient (vd không tìm thấy đơn) — chuyển tiếp nguyên message + status. */
  @ExceptionHandler(HttpStatusCodeException.class)
  public ResponseEntity<Map<String, String>> upstream(HttpStatusCodeException ex) {
    String message = ex.getResponseBodyAsString();
    try {
      var node = new com.fasterxml.jackson.databind.ObjectMapper().readTree(message);
      if (node.has("message")) message = node.get("message").asText();
    } catch (Exception ignored) { }
    return ResponseEntity.status(ex.getStatusCode()).body(body(message == null || message.isBlank() ? "Lỗi khi gọi order-service" : message));
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<Map<String, String>> generic(Exception ex) {
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body("Đã xảy ra lỗi: " + ex.getMessage()));
  }

  private Map<String, String> body(String message) {
    Map<String, String> m = new LinkedHashMap<>();
    m.put("message", message);
    return m;
  }
}
