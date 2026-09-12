package vn.namthang.identity.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.Map;

/**
 * Ký/giải mã JWT access-token chứa email + role + uid. Cùng SecretKey (JWT_SECRET) được
 * chia sẻ giữa TẤT CẢ service để mỗi service tự validate token độc lập, không cần gọi
 * ngược lại identity-service mỗi request (xem ARCHITECTURE.md mục 4.1).
 *
 * KHÁC bản gốc: access token chỉ sống 15 phút (app.jwt.access-expiration-ms), thay vì 1
 * ngày, để giảm thiệt hại nếu token bị lộ — đi kèm với refresh token dài hạn lưu ở Redis
 * (xem RefreshTokenService) để người dùng không phải đăng nhập lại liên tục.
 */
@Service
public class JwtService {
  private final SecretKey key;
  private final long accessExpirationMs;

  public JwtService(
      @Value("${app.jwt.secret}") String secret,
      @Value("${app.jwt.access-expiration-ms}") long accessExpirationMs) {
    // Đệm secret cho đủ 256 bit nếu người dùng đặt secret ngắn trong .env demo — giống hệt bản gốc.
    String padded = (secret + "namthang-coffee-default-signing-key-please-change").substring(0, 32);
    this.key = Keys.hmacShaKeyFor(padded.getBytes());
    this.accessExpirationMs = accessExpirationMs;
  }

  public String generateAccess(String email, String role, Long userId) {
    Date now = new Date();
    return Jwts.builder()
        .subject(email)
        .claims(Map.of("role", role, "uid", userId))
        .issuedAt(now)
        .expiration(new Date(now.getTime() + accessExpirationMs))
        .signWith(key)
        .compact();
  }

  public Claims parse(String token) {
    return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
  }
}
