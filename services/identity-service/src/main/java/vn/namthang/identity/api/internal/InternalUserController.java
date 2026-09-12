package vn.namthang.identity.api.internal;

import vn.namthang.identity.api.dto.UserDtos.UserSummary;
import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.repo.UserRepository;
import org.springframework.web.bind.annotation.*;

import java.util.NoSuchElementException;

/**
 * API nội bộ (không qua Kong, không yêu cầu JWT khách) — các service khác gọi để lấy
 * thông tin user cơ bản. Xem ARCHITECTURE.md mục 3.1.
 */
@RestController
@RequestMapping("/internal/users")
public class InternalUserController {
  private final UserRepository users;

  public InternalUserController(UserRepository users) {
    this.users = users;
  }

  @GetMapping("/{id}")
  public UserSummary one(@PathVariable Long id) {
    User u = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    return new UserSummary(u.id, u.email, u.fullName, u.phone, u.role, u.active);
  }

  public record CountResponse(long count) {}

  @GetMapping("/count")
  public CountResponse count(@RequestParam Role role) {
    return new CountResponse(users.findByRole(role).size());
  }
}
