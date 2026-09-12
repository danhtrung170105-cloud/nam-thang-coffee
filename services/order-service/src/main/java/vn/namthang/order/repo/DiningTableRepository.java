package vn.namthang.order.repo;

import vn.namthang.order.domain.DiningTable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface DiningTableRepository extends JpaRepository<DiningTable, Long> {
  Optional<DiningTable> findByCode(String code);
  Optional<DiningTable> findByQrToken(String qrToken);
}
