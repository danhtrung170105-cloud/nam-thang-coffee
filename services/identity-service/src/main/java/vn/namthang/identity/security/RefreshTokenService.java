package vn.namthang.identity.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Set;

/**
 * Refresh token đối lập với access token JWT ngắn hạn: một chuỗi ngẫu nhiên 256-bit
 * (không phải JWT — không ai giải mã được gì từ nó) lưu trong Redis với key
 * "refresh:<token>" -> userId, TTL app.jwt.refresh-expiration-ms (mặc định 7 ngày).
 *
 * Rotation: mỗi lần refresh() được gọi thành công, token cũ bị xoá NGAY LẬP TỨC và một
 * token mới được cấp — nếu kẻ tấn công lấy trộm 1 refresh token và dùng nó trước chủ sở
 * hữu thật, lần dùng hợp lệ tiếp theo của chủ sở hữu thật sẽ thất bại (đã bị rotate),
 * đây là dấu hiệu để hệ thống (hoặc người dùng) biết token đã bị lộ.
 */
@Service
public class RefreshTokenService {
  private static final String PREFIX = "refresh:";
  private final StringRedisTemplate redis;
  private final long refreshExpirationMs;
  private final SecureRandom random = new SecureRandom();

  public RefreshTokenService(
      StringRedisTemplate redis,
      @Value("${app.jwt.refresh-expiration-ms}") long refreshExpirationMs) {
    this.redis = redis;
    this.refreshExpirationMs = refreshExpirationMs;
  }

  public String issue(Long userId) {
    String token = randomToken();
    redis.opsForValue().set(PREFIX + token, String.valueOf(userId), Duration.ofMillis(refreshExpirationMs));
    return token;
  }

  /** Trả về userId nếu token hợp lệ, đồng thời xoá token cũ (rotation) — null nếu không hợp lệ/hết hạn. */
  public Long consume(String token) {
    if (token == null || token.isBlank()) return null;
    String key = PREFIX + token;
    String userId = redis.opsForValue().get(key);
    if (userId == null) return null;
    redis.delete(key);
    try {
      return Long.parseLong(userId);
    } catch (NumberFormatException e) {
      return null;
    }
  }

  public void revoke(String token) {
    if (token != null && !token.isBlank()) redis.delete(PREFIX + token);
  }

  /**
   * Thu hồi toàn bộ phiên có thể làm mới của một tài khoản. Dùng khi Chủ quán khoá
   * hoặc xoá nhân sự để họ không thể lấy access token mới từ một phiên cũ.
   *
   * Redis chỉ lưu token ngẫu nhiên làm key, vì vậy cần đối chiếu value (userId).
   * Số refresh token của ứng dụng nhỏ; không dùng KEYS ở luồng đăng nhập thông thường.
   */
  public void revokeAllForUser(Long userId) {
    if (userId == null) return;
    Set<String> keys = redis.keys(PREFIX + "*");
    if (keys == null || keys.isEmpty()) return;
    String expectedUserId = String.valueOf(userId);
    for (String key : keys) {
      if (expectedUserId.equals(redis.opsForValue().get(key))) {
        redis.delete(key);
      }
    }
  }

  private String randomToken() {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
