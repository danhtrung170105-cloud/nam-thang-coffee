package vn.namthang.identity.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;

public class AuthDtos {
  /** identifier có thể là email hoặc tên đăng nhập. */
  public record LoginRequest(@NotBlank String identifier, @NotBlank String password) {}

  public record RegisterRequest(
      @NotBlank @Email String email,
      @NotBlank @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$", message = "Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang; không có khoảng trắng") String username,
      @NotBlank @Size(min = 8, message = "Mật khẩu tối thiểu 8 ký tự")
      @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).+$", message = "Mật khẩu cần có chữ hoa, chữ thường và số") String password,
      @NotBlank @Size(min = 2, max = 80) @Pattern(regexp = "^[\\p{L}]+(?: [\\p{L}]+)*$", message = "Họ tên chỉ dùng chữ cái và một khoảng trắng giữa các từ") String fullName,
      @NotBlank @Pattern(regexp = "^(?:\\+84|0)(?:3|5|7|8|9)\\d{8}$", message = "Số điện thoại Việt Nam không hợp lệ") String phone) {}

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
