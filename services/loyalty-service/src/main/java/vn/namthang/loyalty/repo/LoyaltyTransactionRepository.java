package vn.namthang.loyalty.repo;

import vn.namthang.loyalty.domain.LoyaltyTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LoyaltyTransactionRepository extends JpaRepository<LoyaltyTransaction, Long> {
  List<LoyaltyTransaction> findByUserIdOrderByCreatedAtDesc(Long userId);
}
