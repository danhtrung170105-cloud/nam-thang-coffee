package vn.namthang.ai.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;

/** Giống hệt JwtService của các service khác — cùng JWT_SECRET nên xác thực được token do identity-service phát hành. */
@Service
public class JwtService {
  private final SecretKey key;

  public JwtService(@Value("${app.jwt.secret}") String secret) {
    String padded = (secret + "namthang-coffee-default-signing-key-please-change").substring(0, 32);
    this.key = Keys.hmacShaKeyFor(padded.getBytes());
  }

  public Claims parse(String token) {
    return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
  }
}
