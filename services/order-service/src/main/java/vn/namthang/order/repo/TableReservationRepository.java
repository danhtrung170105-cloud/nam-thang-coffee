package vn.namthang.order.repo;

import vn.namthang.order.domain.TableReservation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TableReservationRepository extends JpaRepository<TableReservation, Long> {
  Optional<TableReservation> findByCode(String code);
  List<TableReservation> findByCancelledFalse();
}
