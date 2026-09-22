package vn.namthang.identity.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

/**
 * Tài khoản dùng chung cho khách hàng và toàn bộ nhân sự — giống hệt bản gốc, TRỪ việc
 * trường loyaltyPoints đã được BỎ khỏi entity này (điểm tích luỹ nay do loyalty-service sở
 * hữu hoàn toàn, xem ARCHITECTURE.md mục 2). Bất kỳ chỗ nào cần điểm tích luỹ của user đều
 * phải gọi sang loyalty-service.
 */
@Entity
@Table(name = "app_users")
public class User {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true, nullable = false)
  public String email;

  /** Tên đăng nhập độc lập với email, do người dùng chọn khi đăng ký. */
  @Column(unique = true)
  public String username;

  @JsonIgnore
  @Column(nullable = false)
  public String passwordHash;

  public String fullName;
  // Số điện thoại là bắt buộc khi khách tự đăng ký; tài khoản nhân sự cũ có thể chưa có.
  @Column(unique = true)
  public String phone;

  // MỚI: địa chỉ giao hàng mặc định, thu thập ngay lúc đăng ký (tự điền qua định vị trình
  // duyệt hoặc gõ tay) để khách đặt giao hàng không phải nhập lại từ đầu. Tuỳ chọn — tài
  // khoản nhân sự và khách đăng ký trước khi có tính năng này có thể để trống.
  @Column(length = 500)
  public String address;

  @Enumerated(EnumType.STRING)
  public Role role = Role.CUSTOMER;

  public boolean active = true;
  public Instant createdAt = Instant.now();

  public User() {}

  public User(String email, String passwordHash, String fullName, Role role) {
    this.email = email;
    this.passwordHash = passwordHash;
    this.fullName = fullName;
    this.role = role;
  }

  public static String usernameFromEmail(String email) {
    int at = email == null ? -1 : email.indexOf('@');
    return (at > 0 ? email.substring(0, at) : email).toLowerCase();
  }
}
