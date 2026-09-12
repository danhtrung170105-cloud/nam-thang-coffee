package vn.namthang.identity.repo;

import vn.namthang.identity.domain.CustomerMemory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

/** Giữ nguyên y hệt bản gốc (vn.namthang.repo.CustomerMemoryRepository). */
public interface CustomerMemoryRepository extends JpaRepository<CustomerMemory, Long> {
  List<CustomerMemory> findAllByOrderByCreatedAtDesc();
}
