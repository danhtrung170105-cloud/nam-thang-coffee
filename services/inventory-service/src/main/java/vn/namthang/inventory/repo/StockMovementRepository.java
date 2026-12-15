package vn.namthang.inventory.repo;

import vn.namthang.inventory.domain.StockMovement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.time.Instant;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {
  List<StockMovement> findTop100ByOrderByCreatedAtDesc();
  List<StockMovement> findTop100ByCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByCreatedAtDesc(Instant from, Instant to);
  List<StockMovement> findByIngredientIdOrderByCreatedAtDesc(Long ingredientId);
}
