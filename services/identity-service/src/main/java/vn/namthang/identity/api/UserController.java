package vn.namthang.identity.api;

import jakarta.validation.Valid;
import vn.namthang.identity.api.dto.UserDtos.StaffCreateRequest;
import vn.namthang.identity.api.dto.UserDtos.UserView;
import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.exception.ApiException;
import vn.namthang.identity.repo.UserRepository;
import vn.namthang.identity.service.LoyaltyClient;
import vn.namthang.identity.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/** Tương đương bản gốc (vn.namthang.api.UserController) — path/quyền giữ nguyên. */
@RestController
@RequestMapping("/api/users")
// Nhân sự là vùng quản trị cấp cao: chỉ Chủ quán (OWNER) được xem, tạo,
// phân quyền hoặc thay đổi trạng thái tài khoản. Quản lý không thể khoá Chủ quán.
@PreAuthorize("hasRole('OWNER')")
public class UserController {
  private final UserRepository users;
  private final PasswordEncoder encoder;
  private final LoyaltyClient loyalty;

  public UserController(UserRepository users, PasswordEncoder encoder, LoyaltyClient loyalty) {
    this.users = users;
    this.encoder = encoder;
    this.loyalty = loyalty;
  }

  @GetMapping("/staff")
  public List<UserView> staff() {
    return users.findAll().stream()
        .filter(u -> u.role != Role.CUSTOMER)
        .map(u -> view(u, 0))
        .toList();
  }

  @GetMapping("/customers")
  public List<UserView> customers() {
    List<User> customers = users.findByRole(Role.CUSTOMER);
    Map<String, Integer> balances = loyalty.balancesOf(customers.stream().map(u -> u.id).toList());
    return customers.stream().map(u -> view(u, balances.getOrDefault(String.valueOf(u.id), 0))).toList();
  }

  @PostMapping("/staff")
  @ResponseStatus(HttpStatus.CREATED)
  public UserView createStaff(@Valid @RequestBody StaffCreateRequest body) {
    String email = body.email().toLowerCase();
    String username = body.username().trim().toLowerCase();
    if (users.existsByEmail(email)) throw ApiException.conflict("Email đã được sử dụng");
    if (users.existsByUsernameIgnoreCase(username)) throw ApiException.conflict("Tên đăng nhập đã được sử dụng");
    if (body.role() == null || body.role() == Role.CUSTOMER) {
      throw new IllegalArgumentException("Vai trò nhân sự không hợp lệ");
    }
    User user = new User(email, encoder.encode(body.password()), body.fullName(), body.role());
    user.username = username;
    return view(users.save(user), 0);
  }

  @PatchMapping("/{id}/active")
  public UserView setActive(@PathVariable Long id, @RequestParam boolean active,
      @org.springframework.security.core.annotation.AuthenticationPrincipal CurrentUser principal) {
    if (principal != null && principal.id().equals(id) && !active) {
      throw ApiException.conflict("Không thể tự khoá tài khoản đang đăng nhập");
    }
    User user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    user.active = active;
    return view(users.save(user), loyalty.balanceOf(user.id));
  }

  @PatchMapping("/{id}/role")
  public UserView setRole(@PathVariable Long id, @RequestParam Role role) {
    User user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    user.role = role;
    return view(users.save(user), loyalty.balanceOf(user.id));
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteStaff(@PathVariable Long id,
      @org.springframework.security.core.annotation.AuthenticationPrincipal CurrentUser principal) {
    if (principal != null && principal.id().equals(id)) {
      throw ApiException.conflict("Không thể xoá tài khoản đang đăng nhập");
    }
    User user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    if (user.role == Role.CUSTOMER) {
      throw ApiException.conflict("Chỉ có thể xoá tài khoản nhân sự tại đây");
    }
    users.delete(user);
  }

  private UserView view(User u, int points) {
    return new UserView(u.id, u.email, u.username, u.fullName, u.phone, u.role, u.active, points);
  }
}
