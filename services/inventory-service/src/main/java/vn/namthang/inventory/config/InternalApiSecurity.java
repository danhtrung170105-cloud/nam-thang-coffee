package vn.namthang.inventory.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.web.client.RestClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Service credentials never come from a browser JWT or from a public request. */
@Configuration
public class InternalApiSecurity {
  @Bean
  @Order(Ordered.HIGHEST_PRECEDENCE + 10)
  public OncePerRequestFilter internalApiGuard(@Value("${INTERNAL_API_TOKEN:}") String token) {
    return new OncePerRequestFilter() {
      @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
          FilterChain chain) throws ServletException, IOException {
        String path = request.getServletPath();
        if (path.equals("/internal") || path.startsWith("/internal/")) {
          String supplied = request.getHeader("X-Service-Token");
          if (token.isBlank() || supplied == null || !MessageDigest.isEqual(
              token.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8))) {
            response.setStatus(token.isBlank() ? 503 : 401);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"message\":\"Không được phép truy cập API nội bộ\"}");
            return;
          }
        }
        chain.doFilter(request, response);
      }
    };
  }

  @Bean
  public static BeanPostProcessor serviceCredentials(@Value("${INTERNAL_API_TOKEN:}") String token) {
    return new BeanPostProcessor() {
      @Override public Object postProcessAfterInitialization(Object bean, String name) {
        if (bean instanceof RestClient.Builder builder) builder.requestInterceptor((request, body, execution) -> {
      // Do not send this credential to Gemini, embeddings or other public APIs.
      if (request.getURI().getPath().startsWith("/internal/") && !token.isBlank()) {
        request.getHeaders().set("X-Service-Token", token);
      }
      return execution.execute(request, body);
        });
        return bean;
      }
    };
  }
}

