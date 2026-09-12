package vn.namthang.catalog.security;

public record CurrentUser(Long id, String email, String role) {}
