package vn.namthang.catalog.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;

/** Chỉ dùng để VALIDATE access token phát hành bởi identity-service (cùng JWT_SECRET) — service này không phát hành token. */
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
