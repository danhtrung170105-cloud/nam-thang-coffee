package vn.namthang.order.security;

public record CurrentUser(Long id, String email, String role) {}
