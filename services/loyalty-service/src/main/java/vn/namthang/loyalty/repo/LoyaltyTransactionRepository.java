package vn.namthang.loyalty.repo;

import vn.namthang.loyalty.domain.LoyaltyReason;
import vn.namthang.loyalty.domain.LoyaltyTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LoyaltyTransactionRepository extends JpaRepository<LoyaltyTransaction, Long> {
  List<LoyaltyTransaction> findByUserIdOrderByCreatedAtDesc(Long userId);

  /** Kafka có cơ chế giao lại sự kiện; một đơn hoàn tất chỉ được cộng điểm đúng một lần. */
  boolean existsByUserIdAndOrderIdAndReason(Long userId, Long orderId, LoyaltyReason reason);
}
