package vn.namthang.identity.repo;

import vn.namthang.identity.domain.Role;
import vn.namthang.identity.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

  @Query("""
      select u from User u
      where u.role = :role
        and (:active is null or u.active = :active)
        and (
          :query = ''
          or lower(coalesce(u.fullName, '')) like lower(concat('%', :query, '%'))
          or lower(coalesce(u.email, '')) like lower(concat('%', :query, '%'))
          or lower(coalesce(u.username, '')) like lower(concat('%', :query, '%'))
          or lower(coalesce(u.phone, '')) like lower(concat('%', :query, '%'))
        )
      """)
  Page<User> searchByRole(@Param("role") Role role, @Param("active") Boolean active,
      @Param("query") String query, Pageable pageable);

  long countByRole(Role role);
  long countByRoleAndActive(Role role, boolean active);
}
