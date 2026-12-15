package vn.namthang.identity.api;

import jakarta.validation.Valid;
import vn.namthang.identity.api.dto.UserDtos.StaffCreateRequest;
import vn.namthang.identity.api.dto.UserDtos.UserView;
import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.domain.StaffAuditLog;
import vn.namthang.identity.repo.StaffAuditLogRepository;
import vn.namthang.identity.exception.ApiException;
import vn.namthang.identity.repo.UserRepository;
import vn.namthang.identity.service.LoyaltyClient;
import vn.namthang.identity.security.CurrentUser;
import vn.namthang.identity.security.RefreshTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import vn.namthang.identity.api.dto.UserDtos.StaffAuditView;
import vn.namthang.identity.api.dto.UserDtos.CustomerPage;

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
  private final StaffAuditLogRepository auditLogs;
  private final RefreshTokenService refreshTokens;

  public UserController(UserRepository users, PasswordEncoder encoder, LoyaltyClient loyalty,
      StaffAuditLogRepository auditLogs, RefreshTokenService refreshTokens) {
    this.users = users;
    this.encoder = encoder;
    this.loyalty = loyalty;
    this.auditLogs = auditLogs;
    this.refreshTokens = refreshTokens;
  }

  @GetMapping("/staff")
  public List<UserView> staff() {
    return users.findAll().stream()
        .filter(u -> u.role != Role.CUSTOMER)
        .map(u -> view(u, 0))
        .toList();
  }

  @GetMapping("/staff/audit")
  public List<StaffAuditView> staffAudit() {
    return auditLogs.findTop100ByOrderByCreatedAtDesc().stream()
        .map(log -> new StaffAuditView(log.id, log.targetUserId, log.targetName, log.actorName, log.action, log.detail, log.createdAt))
        .toList();
  }

  // MỚI (trang Quản lý khách hàng): cho phép Quản lý (không chỉ Chủ quán) xem danh sách khách
  // hàng — đây là thao tác CHỈ ĐỌC, còn khoá/mở tài khoản và các thay đổi khác vẫn giữ nguyên
  // hasRole('OWNER') ở class-level phía trên (ghi đè method-level chỉ áp dụng cho đúng hàm này).
  @GetMapping("/customers")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public CustomerPage customers(
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(required = false) Boolean active) {
    int safePage = Math.max(0, page);
    int safeSize = Math.min(100, Math.max(10, size));
    var result = users.searchByRole(Role.CUSTOMER, active, q == null ? "" : q.trim(),
        PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt")));
    Map<String, Integer> balances = loyalty.balancesOf(result.getContent().stream().map(u -> u.id).toList());
    List<UserView> items = result.getContent().stream()
        .map(u -> view(u, balances.getOrDefault(String.valueOf(u.id), 0)))
        .toList();
    return new CustomerPage(items, users.countByRole(Role.CUSTOMER),
        users.countByRoleAndActive(Role.CUSTOMER, true), result.getTotalElements(),
        result.getNumber(), result.getSize(), result.getTotalPages());
  }

  @PostMapping("/staff")
  @ResponseStatus(HttpStatus.CREATED)
  public UserView createStaff(@Valid @RequestBody StaffCreateRequest body,
      @org.springframework.security.core.annotation.AuthenticationPrincipal CurrentUser principal) {
    String email = body.email().toLowerCase();
    String username = body.username().trim().toLowerCase();
    if (users.existsByEmail(email)) throw ApiException.conflict("Email đã được sử dụng");
    if (users.existsByUsernameIgnoreCase(username)) throw ApiException.conflict("Tên đăng nhập đã được sử dụng");
    if (body.role() == null || body.role() == Role.CUSTOMER) {
      throw new IllegalArgumentException("Vai trò nhân sự không hợp lệ");
    }
    User user = new User(email, encoder.encode(body.password()), body.fullName(), body.role());
    user.username = username;
    User saved = users.save(user);
    log(principal, saved, "CREATE", "Tạo tài khoản với vai trò " + saved.role);
    return view(saved, 0);
  }

  @PatchMapping("/{id}/active")
  public UserView setActive(@PathVariable Long id, @RequestParam boolean active,
      @org.springframework.security.core.annotation.AuthenticationPrincipal CurrentUser principal) {
    if (principal != null && principal.id().equals(id) && !active) {
      throw ApiException.conflict("Không thể tự khoá tài khoản đang đăng nhập");
    }
    User user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    user.active = active;
    User saved = users.save(user);
    if (!active) refreshTokens.revokeAllForUser(saved.id);
    log(principal, saved, active ? "ACTIVATE" : "DEACTIVATE", active ? "Mở lại tài khoản" : "Khoá tài khoản");
    return view(saved, loyalty.balanceOf(user.id));
  }

  @PatchMapping("/{id}/role")
  public UserView setRole(@PathVariable Long id, @RequestParam Role role,
      @org.springframework.security.core.annotation.AuthenticationPrincipal CurrentUser principal) {
    User user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
    Role previous = user.role;
    user.role = role;
    User saved = users.save(user);
    log(principal, saved, "ROLE_CHANGE", "Đổi vai trò từ " + previous + " sang " + role);
    return view(saved, loyalty.balanceOf(user.id));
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
    log(principal, user, "DELETE", "Xoá tài khoản khỏi hệ thống");
    refreshTokens.revokeAllForUser(user.id);
    users.delete(user);
  }

  private UserView view(User u, int points) {
    return new UserView(u.id, u.email, u.username, u.fullName, u.phone, u.role, u.active, points, u.createdAt);
  }

  private void log(CurrentUser principal, User target, String action, String detail) {
    String actorName = principal == null ? "Hệ thống" : principal.email();
    Long actorId = principal == null ? null : principal.id();
    auditLogs.save(new StaffAuditLog(actorId, actorName, target, action, detail));
  }
}
