package vn.namthang.order.security;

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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
  private final JwtService jwt;
  private final RestClient identityClient;

  public JwtAuthFilter(
      JwtService jwt,
      RestClient.Builder restClientBuilder,
      @Value("${services.identity-base-url}") String identityBaseUrl) {
    this.jwt = jwt;
    this.identityClient = restClientBuilder
        .baseUrl(identityBaseUrl.replaceFirst("/api/?$", ""))
        .build();
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain chain)
      throws ServletException, IOException {
    String header = request.getHeader("Authorization");
    if (header != null && header.startsWith("Bearer ")) {
      CurrentUser user = null;
      try {
        Claims claims = jwt.parse(header.substring(7));
        String role = claims.get("role", String.class);
        Object uidClaim = claims.get("uid");
        Long uid = uidClaim instanceof Number number ? number.longValue() : null;
        user = new CurrentUser(uid, claims.getSubject(), role);
      } catch (JwtException | IllegalArgumentException ignored) {
        // During a rolling deployment, the order and identity services can briefly use
        // different JWT secrets. Ask the token issuer to verify the same bearer token
        // instead of treating an authenticated cashier as anonymous.
        user = verifyWithIdentity(header);
      }
      if (user != null && user.id() != null && user.role() != null) {
        var auth = new UsernamePasswordAuthenticationToken(
            user, null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
        SecurityContextHolder.getContext().setAuthentication(auth);
      }
    }
    chain.doFilter(request, response);
  }

  private CurrentUser verifyWithIdentity(String authorizationHeader) {
    try {
      IdentityProfile profile = identityClient.get()
          .uri("/api/auth/me")
          .header(HttpHeaders.AUTHORIZATION, authorizationHeader)
          .retrieve()
          .body(IdentityProfile.class);
      if (profile == null || profile.id() == null || profile.role() == null) {
        return null;
      }
      return new CurrentUser(profile.id(), profile.email(), profile.role());
    } catch (Exception ignored) {
      return null;
    }
  }

  private record IdentityProfile(Long id, String email, String role) {}
}
