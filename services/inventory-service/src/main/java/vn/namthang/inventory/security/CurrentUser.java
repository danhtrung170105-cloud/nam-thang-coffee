package vn.namthang.inventory.security;

public record CurrentUser(Long id, String email, String role) {}
