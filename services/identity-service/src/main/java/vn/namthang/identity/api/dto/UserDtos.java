package vn.namthang.identity.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import vn.namthang.identity.domain.Role;

public class UserDtos {
  public record StaffCreateRequest(@NotBlank @Email String email, @NotBlank @Size(min = 3, max = 40) String username, @NotBlank String password, @NotBlank String fullName, Role role) {}

  public record UserView(Long id, String email, String username, String fullName, String phone, Role role, boolean active, int loyaltyPoints, Instant createdAt) {}

  public record CustomerPage(
      List<UserView> items,
      long total,
      long activeTotal,
      long matchingTotal,
      int page,
      int size,
      int totalPages
  ) {}

  public record StaffAuditView(Long id, Long targetUserId, String targetName, String actorName, String action, String detail, Instant createdAt) {}

  /** Dùng cho các service khác gọi /internal/users/{id} — tối giản, không lộ passwordHash. */
  public record UserSummary(Long id, String email, String fullName, String phone, Role role, boolean active) {}
}
