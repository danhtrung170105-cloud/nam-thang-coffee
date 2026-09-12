package vn.namthang.catalog.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "promotions")
public class Promotion {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true)
  public String code;

  public String description;

  @Enumerated(EnumType.STRING)
  public PromotionType type = PromotionType.PERCENT;

  @Column(name = "discount_value")
  public BigDecimal value = BigDecimal.ZERO;

  public BigDecimal minOrderTotal = BigDecimal.ZERO;
  public boolean active = true;
  public Instant expiresAt;
  public Integer usageLimit;
  public int usedCount = 0;
}
