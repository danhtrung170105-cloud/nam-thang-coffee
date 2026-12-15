package vn.namthang.inventory.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
  private final RestClient identity;
  public JwtAuthFilter(RestClient.Builder builder,
      @Value("${services.identity-base-url:${IDENTITY_SERVICE_URL:http://localhost:8081}}") String url) {
    SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
    timeouts.setConnectTimeout(3000);
    timeouts.setReadTimeout(5000);
    identity = builder.clone().baseUrl(url.replaceFirst("/api/?$", ""))
        .requestFactory(timeouts).build();
  }

  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
      FilterChain chain) throws ServletException, IOException {
    String header = request.getHeader(HttpHeaders.AUTHORIZATION);
    if (header != null && header.startsWith("Bearer ")) {
      try {
        // Check expiry AND current account state/role, with no stale-token fallback.
        Profile profile = identity.get().uri("/api/auth/session")
            .header(HttpHeaders.AUTHORIZATION, header).retrieve().body(Profile.class);
        if (profile == null || profile.id() == null || profile.role() == null) {
          reject(response, 401); return;
        }
        CurrentUser user = new CurrentUser(profile.id(), profile.email(), profile.role());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
            user, null, List.of(new SimpleGrantedAuthority("ROLE_" + profile.role()))));
      } catch (RestClientResponseException ex) {
        reject(response, ex.getStatusCode().is4xxClientError() ? 401 : 503); return;
      } catch (Exception ex) {
        reject(response, 503); return;
      }
    }
    chain.doFilter(request, response);
  }
  private void reject(HttpServletResponse response, int status) throws IOException {
    response.setStatus(status);
    response.setContentType("application/json;charset=UTF-8");
    response.getWriter().write(status == 401
        ? "{\"message\":\"Phiên đăng nhập không còn hợp lệ hoặc tài khoản đã bị khóa\"}"
        : "{\"message\":\"Dịch vụ xác thực chưa phản hồi, vui lòng thử lại\"}");
  }
  private record Profile(Long id, String email, String role) {}
}

