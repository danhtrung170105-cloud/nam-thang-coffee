package vn.namthang.identity.config;

import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.repo.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Map;
import java.util.Set;

/**
 * Tài khoản demo — phần tương ứng với đoạn tạo user trong SeedData.java gốc, để login demo hoạt
 * động ngay trên môi trường phát triển. Toàn bộ khối seed (mật khẩu "demo123" ai đọc mã nguồn
 * cũng biết, kể cả tài khoản OWNER) chỉ chạy khi SEED_DEMO_USERS=true — mặc định TẮT để tài khoản
 * demo không tự sinh ra trên production nếu ai đó quên đặt biến môi trường. docker-compose dùng
 * cho máy dev đã tự bật biến này; Render (production) không đặt nên mặc định vẫn an toàn.
 */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedUsers(UserRepository users, PasswordEncoder encoder,
      @Value("${app.seed-demo-users:false}") boolean seedDemoUsers) {
    return args -> {
      // Bổ sung username cho dữ liệu đã tạo ở các lần chạy phiên bản cũ — đây là việc di trú dữ
      // liệu thật (không tạo tài khoản mới), nên vẫn chạy bất kể SEED_DEMO_USERS.
      users.findAll().forEach(user -> {
        if (user.username == null || user.username.isBlank()) {
          user.username = User.usernameFromEmail(user.email);
          users.save(user);
        }
      });
      if (!seedDemoUsers) return;
      if (users.count() == 0) {
        users.save(demo("manager", "manager@namthang.local", encoder, "Store Manager", Role.MANAGER));
        users.save(demo("owner", "owner@namthang.local", encoder, "Administrator", Role.OWNER));
        // Vai trò STAFF (thu ngân kiêm phục vụ) đã gộp vào CASHIER — không seed tài khoản
        // demo riêng nữa, "cashier@namthang.local" bên dưới đã đóng vai trò này.
        users.save(demo("barista", "barista@namthang.local", encoder, "Barista", Role.BARISTA));
        users.save(demo("cashier", "cashier@namthang.local", encoder, "Cashier", Role.CASHIER));
        users.save(demo("khach", "khach@namthang.local", encoder, "Khách Demo", Role.CUSTOMER));
      }
      // Chuẩn hoá nhãn của tài khoản demo theo vai trò hệ thống, không hiển thị tên người thật.
      // Chỉ thay các giá trị seed cũ/đã từng dùng, không ghi đè tên do chủ quán tự sửa.
      Map<String, Set<String>> knownDemoNames = Map.of(
          "manager@namthang.local", Set.of("Chị Quản lý", "Olivia Bennett"),
          "owner@namthang.local", Set.of("Chủ quán Năm Tháng", "Alexander Morgan"),
          "barista@namthang.local", Set.of("Minh Pha chế", "Ethan Cooper"),
          "cashier@namthang.local", Set.of("An Thu ngân", "Sophia Reed"));
      Map<String, String> roleLabels = Map.of(
          "manager@namthang.local", "Store Manager",
          "owner@namthang.local", "Administrator",
          "barista@namthang.local", "Barista",
          "cashier@namthang.local", "Cashier");
      users.findAll().forEach(user -> {
        if (knownDemoNames.containsKey(user.email) && knownDemoNames.get(user.email).contains(user.fullName)) {
          user.fullName = roleLabels.get(user.email);
          users.save(user);
        }
      });

      // Tài khoản chủ quán demo luôn phải truy cập được để kiểm thử các màn quản trị.
      users.findByEmail("owner@namthang.local").ifPresentOrElse(owner -> {
        if (!owner.active) {
          owner.active = true;
          users.save(owner);
        }
      }, () -> users.save(demo("owner", "owner@namthang.local", encoder, "Administrator", Role.OWNER)));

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
