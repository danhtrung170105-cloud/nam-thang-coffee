package vn.namthang.loyalty.domain;

import jakarta.persistence.*;

/**
 * MỚI so với bản gốc: bản gốc lưu điểm ngay trên entity User (User.loyaltyPoints). Vì
 * User nay thuộc identity-service, loyalty-service phải tự giữ số dư của riêng mình —
 * đây là bảng "nguồn sự thật" (source of truth) duy nhất cho điểm tích luỹ trong toàn hệ
 * thống (xem ARCHITECTURE.md mục 2).
 */
@Entity
@Table(name = "loyalty_balances")
public class LoyaltyBalance {
  @Id
  public Long userId;

  public int points = 0;

  public LoyaltyBalance() {}

  public LoyaltyBalance(Long userId) {
    this.userId = userId;
  }
}
