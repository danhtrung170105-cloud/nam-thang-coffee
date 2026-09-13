package vn.namthang.identity.repo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.namthang.identity.domain.StaffAuditLog;

public interface StaffAuditLogRepository extends JpaRepository<StaffAuditLog, Long> {
  List<StaffAuditLog> findTop100ByOrderByCreatedAtDesc();
}
