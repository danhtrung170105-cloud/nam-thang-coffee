package vn.namthang.identity.config;

import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.repo.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Tài khoản demo — phần tương ứng với đoạn tạo user trong SeedData.java gốc, để login demo hoạt động ngay. */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedUsers(UserRepository users, PasswordEncoder encoder) {
    return args -> {
      // Bổ sung username cho dữ liệu đã tạo ở các lần chạy phiên bản cũ.
      users.findAll().forEach(user -> {
        if (user.username == null || user.username.isBlank()) {
          user.username = User.usernameFromEmail(user.email);
          users.save(user);
        }
      });
      if (users.count() == 0) {
        users.save(demo("manager", "manager@namthang.local", encoder, "Chị Quản lý", Role.MANAGER));
        users.save(demo("owner", "owner@namthang.local", encoder, "Chủ quán Năm Tháng", Role.OWNER));
        // Vai trò STAFF (thu ngân kiêm phục vụ) đã gộp vào CASHIER — không seed tài khoản
        // demo riêng nữa, "cashier@namthang.local" bên dưới đã đóng vai trò này.
        users.save(demo("barista", "barista@namthang.local", encoder, "Minh Pha chế", Role.BARISTA));
        users.save(demo("cashier", "cashier@namthang.local", encoder, "An Thu ngân", Role.CASHIER));
        users.save(demo("khach", "khach@namthang.local", encoder, "Khách Demo", Role.CUSTOMER));
      }
      // Tài khoản chủ quán demo luôn phải truy cập được để kiểm thử các màn quản trị.
      users.findByEmail("owner@namthang.local").ifPresentOrElse(owner -> {
        if (!owner.active) {
          owner.active = true;
          users.save(owner);
        }
      }, () -> users.save(demo("owner", "owner@namthang.local", encoder, "Chủ quán Năm Tháng", Role.OWNER)));

      // Tác giả các câu chuyện mẫu (customer-memories) — tên phải khớp với SeedData bên order/ai
      // để dữ liệu liên kết đúng qua userId, không phụ thuộc thứ tự service nào khởi động trước.
      users.findByEmail("minhanh@namthang.local").orElseGet(() -> users.save(demo("minhanh", "minhanh@namthang.local", encoder, "Minh Anh", Role.CUSTOMER)));
      users.findByEmail("thaovy@namthang.local").orElseGet(() -> users.save(demo("thaovy", "thaovy@namthang.local", encoder, "Thảo Vy", Role.CUSTOMER)));
      users.findByEmail("quanghuy@namthang.local").orElseGet(() -> users.save(demo("quanghuy", "quanghuy@namthang.local", encoder, "Quang Huy", Role.CUSTOMER)));
      users.findByEmail("khanhlinh@namthang.local").orElseGet(() -> users.save(demo("khanhlinh", "khanhlinh@namthang.local", encoder, "Khánh Linh", Role.CUSTOMER)));
    };
  }

  private static User demo(String username, String email, PasswordEncoder encoder, String fullName, Role role) {
    User user = new User(email, encoder.encode("demo123"), fullName, role);
    user.username = username;
    return user;
  }
}
