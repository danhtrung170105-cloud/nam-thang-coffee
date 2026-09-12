package vn.namthang.order.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpStatusCodeException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.NoSuchElementException;

@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler(NoSuchElementException.class)
  public ResponseEntity<Map<String, String>> notFound(NoSuchElementException ex) {
    return ResponseEntity.status(HttpStatus.NOT_FOUND).body(body(ex.getMessage() == null ? "Không tìm thấy dữ liệu" : ex.getMessage()));
  }

  @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
  public ResponseEntity<Map<String, String>> badRequest(RuntimeException ex) {
    return ResponseEntity.badRequest().body(body(ex.getMessage()));
  }

  @ExceptionHandler(ApiException.class)
  public ResponseEntity<Map<String, String>> apiException(ApiException ex) {
    return ResponseEntity.status(ex.getStatus()).body(body(ex.getMessage()));
  }

  /** Lỗi trả về từ 1 service khác qua RestClient (vd inventory-service báo thiếu nguyên liệu) — chuyển tiếp nguyên message + status. */
  @ExceptionHandler(HttpStatusCodeException.class)
  public ResponseEntity<Map<String, String>> upstream(HttpStatusCodeException ex) {
    String message = ex.getResponseBodyAsString();
    try {
      // Service khác trả {"message": "..."} giống format của chính service này -> lấy lại đúng message.
      var node = new com.fasterxml.jackson.databind.ObjectMapper().readTree(message);
      if (node.has("message")) message = node.get("message").asText();
    } catch (Exception ignored) { }
    return ResponseEntity.status(ex.getStatusCode()).body(body(message == null || message.isBlank() ? "Lỗi khi gọi dịch vụ liên quan" : message));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<Map<String, String>> validation(MethodArgumentNotValidException ex) {
    String msg = ex.getBindingResult().getFieldErrors().stream()
        .findFirst()
        .map(f -> f.getField() + ": " + f.getDefaultMessage())
        .orElse("Dữ liệu không hợp lệ");
    return ResponseEntity.badRequest().body(body(msg));
  }

  private Map<String, String> body(String message) {
    Map<String, String> m = new LinkedHashMap<>();
    m.put("message", message);
    return m;
  }
}
