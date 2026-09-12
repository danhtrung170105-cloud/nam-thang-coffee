package vn.namthang.loyalty.domain;

import jakarta.persistence.*;
import java.time.Instant;

/** Tương đương bản gốc, chỉ đổi "user" (ManyToOne User) thành "userId" (Long) vì User thuộc identity-service. */
@Entity
@Table(name = "loyalty_transactions")
public class LoyaltyTransaction {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  public Long userId;

  /** Dương = tích điểm, âm = dùng điểm đổi ưu đãi. */
  public int points;

  @Enumerated(EnumType.STRING)
  public LoyaltyReason reason = LoyaltyReason.ADJUST;

  public Long orderId;
  public Instant createdAt = Instant.now();
}
