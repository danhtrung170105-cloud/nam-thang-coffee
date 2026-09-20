package vn.namthang.identity.repo;

import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/** Giữ nguyên y hệt bản gốc (vn.namthang.repo.UserRepository). */
public interface UserRepository extends JpaRepository<User, Long> {
  Optional<User> findByEmail(String email);
  Optional<User> findByUsernameIgnoreCase(String username);
  boolean existsByEmail(String email);
  boolean existsByUsernameIgnoreCase(String username);
  boolean existsByPhone(String phone);
  List<User> findByRole(Role role);
}
