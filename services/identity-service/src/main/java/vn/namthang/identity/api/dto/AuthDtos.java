package vn.namthang.identity.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AuthDtos {
  /** identifier có thể là email hoặc tên đăng nhập. */
  public record LoginRequest(@NotBlank String identifier, @NotBlank String password) {}

  public record RegisterRequest(
      @NotBlank @Email String email,
      @NotBlank @Size(min = 3, max = 40, message = "Tên đăng nhập từ 3 đến 40 ký tự") String username,
      @NotBlank @Size(min = 6, message = "Mật khẩu tối thiểu 6 ký tự") String password,
      @NotBlank String fullName,
      String phone) {}

  public record RefreshRequest(@NotBlank String refreshToken) {}

  public record LogoutRequest(String refreshToken) {}

  /**
   * QUAN TRỌNG: tên field "accessToken" phải giữ NGUYÊN — frontend (AuthContext.jsx) đọc
   * trực tiếp "session.accessToken" và lưu cả object "session" này làm "user" trong React
   * state (đọc user.fullName/user.role/user.loyaltyPoints/... trực tiếp), nên không được
   * đổi tên hay bỏ field nào trong đây. "refreshToken" là field MỚI, cộng thêm (additive) —
   * JSON thêm field không làm hỏng code cũ vì JS chỉ đọc field nó cần.
   */
  public record AuthResponse(
      String accessToken,
      String refreshToken,
      Long id,
      String email,
      String username,
      String fullName,
      String role,
      int loyaltyPoints) {}
}
