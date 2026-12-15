package vn.namthang.identity.api;

import jakarta.validation.Valid;
import vn.namthang.identity.api.dto.AuthDtos.*;
import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.exception.ApiException;
import vn.namthang.identity.repo.UserRepository;
import vn.namthang.identity.security.CurrentUser;
import vn.namthang.identity.security.JwtService;
import vn.namthang.identity.security.RateLimitService;
import vn.namthang.identity.security.RefreshTokenService;
import vn.namthang.identity.service.AddressService;
import vn.namthang.identity.service.LoyaltyClient;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.NoSuchElementException;
import java.util.Map;

/**
 * Tương đương bản gốc (vn.namthang.api.AuthController) + 2 endpoint MỚI: /refresh và
 * /logout (xem ARCHITECTURE.md mục 4.1) + chống brute-force qua RateLimitService.
 * Toàn bộ path/JSON contract của login/register/me giữ nguyên, chỉ thêm field
 * "refreshToken" (additive) vào AuthResponse.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
  private final UserRepository users;
  private final PasswordEncoder encoder;
  private final JwtService jwt;
  private final RefreshTokenService refreshTokens;
  private final RateLimitService rateLimit;
  private final LoyaltyClient loyalty;
  private final AddressService addressService;

  public AuthController(UserRepository users, PasswordEncoder encoder, JwtService jwt,
      RefreshTokenService refreshTokens, RateLimitService rateLimit, LoyaltyClient loyalty,
      AddressService addressService) {
    this.users = users;
    this.encoder = encoder;
    this.jwt = jwt;
    this.refreshTokens = refreshTokens;
    this.rateLimit = rateLimit;
    this.loyalty = loyalty;
    this.addressService = addressService;
  }

  /**
   * Endpoint công khai, nhẹ để giao diện đánh thức identity-service khi khách vừa mở
   * màn hình đăng nhập/đăng ký. Không đọc dữ liệu tài khoản và không tạo session.
   */
  @GetMapping("/warm")
  public Map<String, String> warm() {
    return Map.of("status", "ready");
  }

  @PostMapping("/login")
  public AuthResponse login(@Valid @RequestBody LoginRequest body) {
    String identifier = body.identifier().trim().toLowerCase();

    // Chống brute-force: quá số lần sai cho phép trong cửa sổ thời gian -> chặn ngay,
    // không tra DB nữa (giảm tải, không tiết lộ tài khoản có tồn tại hay không).
    if (rateLimit.isLocked(identifier)) {
      throw ApiException.tooManyRequests("Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.");
    }

    User user = identifier.contains("@")
        ? users.findByEmail(identifier).orElse(null)
        : users.findByUsernameIgnoreCase(identifier).orElse(null);
    if (user == null || !encoder.matches(body.password(), user.passwordHash)) {
      rateLimit.recordFailure(identifier);
      throw ApiException.unauthorized("Tên đăng nhập/email hoặc mật khẩu không đúng");
    }
    if (!user.active) throw ApiException.unauthorized("Tài khoản đã bị khoá");

    rateLimit.recordSuccess(identifier);
    return toResponse(user);
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public AuthResponse register(@Valid @RequestBody RegisterRequest body) {
    String email = body.email().trim().toLowerCase();
    if (users.existsByEmail(email)) throw ApiException.conflict("Email đã được sử dụng");
    String username = body.username().toLowerCase();
    if (users.existsByUsernameIgnoreCase(username)) throw ApiException.conflict("Tên đăng nhập đã được sử dụng");
    String phone = body.phone().trim();
    if (users.existsByPhone(phone)) throw ApiException.conflict("Số điện thoại đã được sử dụng");
    User user = new User(email, encoder.encode(body.password()), body.fullName(), Role.CUSTOMER);
    user.username = username;
    user.phone = phone;
    users.save(user);
    // MỚI: nếu khách có nhập/định vị địa chỉ lúc đăng ký, tạo luôn địa chỉ đầu tiên (mặc
    // định) trong sổ địa chỉ — khách quản lý tiếp (sửa/thêm/xoá) ở trang Thông tin & cài đặt.
    addressService.createInitial(user.id, body.address(), body.fullName(), phone);
    return toResponse(user);
  }

  @GetMapping("/me")
  public AuthResponse me(@AuthenticationPrincipal CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    User user = users.findById(principal.id()).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    // JWT access token có thời hạn ngắn, nhưng không được cho phép người vừa bị khoá
    // tiếp tục dùng giao diện trong khoảng thời gian còn lại của token đó.
    if (!user.active) throw ApiException.unauthorized("Tài khoản đã bị khoá");
    return toProfile(user);
  }

  /** MỚI: đổi refresh token (đã hết hạn access token) lấy 1 cặp access+refresh mới — rotation. */
  @PostMapping("/refresh")
  public AuthResponse refresh(@Valid @RequestBody RefreshRequest body) {
    Long userId = refreshTokens.consume(body.refreshToken());
    if (userId == null) throw ApiException.unauthorized("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
    User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Tài khoản không còn tồn tại"));
    if (!user.active) throw ApiException.unauthorized("Tài khoản đã bị khoá");
    return toResponse(user);
  }

  /** MỚI: thu hồi refresh token khi đăng xuất — best-effort, không lỗi nếu token đã hết hạn. */
  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void logout(@RequestBody(required = false) LogoutRequest body) {
    if (body != null) refreshTokens.revoke(body.refreshToken());
  }

  private AuthResponse toResponse(User user) {
    String accessToken = jwt.generateAccess(user.email, user.role.name(), user.id);
    String refreshToken = refreshTokens.issue(user.id);
    int points = loyalty.balanceOf(user.id);
    return new AuthResponse(accessToken, refreshToken, user.id, user.email, user.username, user.fullName, user.role.name(), points);
  }

  /** Cheap introspection: deliberately does not call other services. */
  @GetMapping("/session")
  public Map<String, Object> session(@AuthenticationPrincipal CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    return Map.of("id", principal.id(), "email", principal.email(), "role", principal.role());
  }

  /** Hồ sơ phiên hiện tại; không cấp thêm token mỗi lần giao diện kiểm tra trạng thái. */
  private AuthResponse toProfile(User user) {
    int points = loyalty.balanceOf(user.id);
    return new AuthResponse(null, null, user.id, user.email, user.username, user.fullName, user.role.name(), points);
  }
}
