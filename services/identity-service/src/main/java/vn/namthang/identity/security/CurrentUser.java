package vn.namthang.identity.security;

/** Principal nhẹ được đưa vào SecurityContext sau khi JwtAuthFilter xác thực token — giữ nguyên bản gốc. */
public record CurrentUser(Long id, String email, String role) {}
