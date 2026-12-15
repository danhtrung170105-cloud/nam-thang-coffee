package vn.namthang.identity.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/** Giữ nguyên y hệt bản gốc (vn.namthang.security.JwtAuthFilter) — mỗi service có 1 bản sao độc lập. */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {
  private final JwtService jwt;
  private final vn.namthang.identity.repo.UserRepository users;

  public JwtAuthFilter(JwtService jwt, vn.namthang.identity.repo.UserRepository users) {
    this.jwt = jwt;
    this.users = users;
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain chain)
      throws ServletException, IOException {
    String header = request.getHeader("Authorization");
    // Login/refresh must still work when the browser holds an expired token.
    if (java.util.Set.of("/api/auth/login", "/api/auth/register", "/api/auth/refresh",
        "/api/auth/logout", "/api/auth/warm").contains(request.getServletPath())
        || request.getServletPath().startsWith("/api/auth/social/")) {
      chain.doFilter(request, response);
      return;
    }
    if (header != null && header.startsWith("Bearer ")) {
      try {
        Claims claims = jwt.parse(header.substring(7));
        String role = claims.get("role", String.class);
        Object uidClaim = claims.get("uid");
        Long uid = uidClaim instanceof Number number ? number.longValue() : null;
        var account = uid == null ? null : users.findById(uid).orElse(null);
        if (account == null || !account.active) {
          response.setStatus(401);
          response.setContentType("application/json;charset=UTF-8");
          response.getWriter().write("{\"message\":\"Tài khoản đã bị khóa hoặc không còn tồn tại\"}");
          return;
        }
        role = account.role.name();
        CurrentUser user = new CurrentUser(account.id, account.email, role);
        var auth = new UsernamePasswordAuthenticationToken(
            user, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
        SecurityContextHolder.getContext().setAuthentication(auth);
      } catch (JwtException | IllegalArgumentException ignored) {
        // Token không hợp lệ/hết hạn -> để request đi tiếp như anonymous, SecurityConfig sẽ chặn nếu cần.
      }
    }
    chain.doFilter(request, response);
  }
}
