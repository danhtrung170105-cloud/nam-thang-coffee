package vn.namthang.inventory.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Bản gốc bảo vệ TOÀN BỘ /api/inventory/** bằng @PreAuthorize class-level (không có GET
 * công khai nào) — service này giữ đúng như vậy: mọi request /api/** cần đăng nhập, TRỪ
 * đúng 1 ngoại lệ khai báo bên dưới (max-sellable-quantities).
 *
 * LƯU Ý: @PreAuthorize("permitAll()") đặt trên method của InventoryController KHÔNG đủ
 * để mở công khai 1 endpoint — filter chain ở đây chặn "anyRequest().authenticated()"
 * TRƯỚC KHI request chạm tới method-security, nên request không có JWT vẫn bị 401 ở tầng
 * filter dù method có permitAll(). Phải khai báo permitAll() ngay tại filter chain (như
 * dòng requestMatchers bên dưới) thì mới thực sự công khai được.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {
  private final JwtAuthFilter jwtAuthFilter;

  public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
    this.jwtAuthFilter = jwtAuthFilter;
  }

  @Bean
  public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOriginPatterns(List.of("*"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("*"));
    config.setAllowCredentials(false);
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/**", config);
    return source;
  }

  @Bean
  public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .cors(Customizer.withDefaults())
        .csrf(csrf -> csrf.disable())
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/internal/**").permitAll()
            .requestMatchers("/actuator/**").permitAll()
            // MỚI: trang đặt món của khách (kể cả khách chưa đăng nhập) cần gọi được để
            // biết số phần tối đa còn pha được theo tồn kho (xem ProductModal.jsx) — chỉ
            // đọc, không đổi trạng thái gì, nên mở công khai đúng 1 đường dẫn GET này.
            .requestMatchers(HttpMethod.GET, "/api/inventory/max-sellable-quantities").permitAll()
            // MỚI: xem javadoc InventoryController.maxSellableToppings() — cùng lý do
            // công khai như max-sellable-quantities ở trên.
            .requestMatchers(HttpMethod.GET, "/api/inventory/max-sellable-toppings").permitAll()
            .anyRequest().authenticated())

        .exceptionHandling(e -> e
            .authenticationEntryPoint(unauthorizedEntryPoint())
            .accessDeniedHandler(forbiddenHandler()))
        .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
    return http.build();
  }

  private AuthenticationEntryPoint unauthorizedEntryPoint() {
    return (request, response, authException) -> {
      response.setStatus(401);
      response.setContentType("application/json;charset=UTF-8");
      response.getWriter().write("{\"message\":\"Yêu cầu đăng nhập\"}");
    };
  }

  private AccessDeniedHandler forbiddenHandler() {
    return (request, response, accessDeniedException) -> {
      response.setStatus(403);
      response.setContentType("application/json;charset=UTF-8");
      response.getWriter().write("{\"message\":\"Không đủ quyền truy cập\"}");
    };
  }
}
