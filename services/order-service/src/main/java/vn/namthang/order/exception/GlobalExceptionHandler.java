package vn.namthang.order.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
  // FIX (don hang loi "Yeu cau dang nhap" du /api/orders cho phep khach vang lai): handler
  // upstream() ben duoi relay NGUYEN VAN loi tu 1 service noi bo khac (catalog/inventory/
  // loyalty) goi qua RestClient trong luc tao don - khach thay dung thong bao "Yeu cau dang
  // nhap" cua service kia du chinh request cua khach khong can dang nhap. Log ro status +
  // body that de biet chinh xac cuoc goi nao dang bi 401/403.
  private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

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
    log.error("Loi tu goi noi bo (upstream): status={} body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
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
