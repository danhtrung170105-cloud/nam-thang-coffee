package vn.namthang.identity.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;

/**
 * Chống brute-force đăng nhập bằng bộ đếm trong Redis: mỗi lần đăng nhập SAI cộng 1 vào
 * key "login-fail:<email đã lowercase>", TTL = login-window-seconds (mặc định 15 phút).
 * Vượt quá login-max-attempts (mặc định 5) trong cửa sổ đó -> chặn thêm request đăng
 * nhập cho tới khi key hết hạn, trả 429. Đăng nhập ĐÚNG sẽ xoá bộ đếm ngay.
 *
 * Đếm theo EMAIL (không theo IP) để không bị bỏ qua khi kẻ tấn công đổi IP liên tục;
 * việc chống spam theo IP cho toàn bộ API (bao gồm cả đăng nhập) đã có thêm 1 lớp nữa ở
 * Kong gateway (rate-limiting plugin, xem ARCHITECTURE.md mục 4.2).
 */
@Service
public class RateLimitService {
  private static final String PREFIX = "login-fail:";
  private final StringRedisTemplate redis;
  private final int maxAttempts;
  private final long windowSeconds;

  public RateLimitService(
      StringRedisTemplate redis,
      @Value("${app.rate-limit.login-max-attempts}") int maxAttempts,
      @Value("${app.rate-limit.login-window-seconds}") long windowSeconds) {
    this.redis = redis;
    this.maxAttempts = maxAttempts;
    this.windowSeconds = windowSeconds;
  }

  public boolean isLocked(String email) {
    String raw = redis.opsForValue().get(PREFIX + key(email));
    if (raw == null) return false;
    try {
      return Long.parseLong(raw) >= maxAttempts;
    } catch (NumberFormatException e) {
      return false;
    }
  }

  public void recordFailure(String email) {
    String redisKey = PREFIX + key(email);
    Long count = redis.opsForValue().increment(redisKey);
    if (count != null && count == 1L) {
      redis.expire(redisKey, Duration.ofSeconds(windowSeconds));
    }
  }

  public void recordSuccess(String email) {
    redis.delete(PREFIX + key(email));
  }

  private String key(String email) {
    return email == null ? "" : email.toLowerCase();
  }
}
