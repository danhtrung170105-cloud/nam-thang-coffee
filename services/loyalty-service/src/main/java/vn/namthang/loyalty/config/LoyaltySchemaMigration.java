package vn.namthang.loyalty.config;

import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Hibernate tự cập nhật entity nhưng không nới CHECK constraint đã có sẵn trên PostgreSQL.
 * Migration nhỏ này giữ dữ liệu cũ và bổ sung lý do hoàn điểm cho các môi trường đã chạy trước đó.
 */
@Component
public class LoyaltySchemaMigration {
  private final JdbcTemplate jdbc;

  public LoyaltySchemaMigration(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @PostConstruct
  void allowRefundReason() {
    jdbc.execute("ALTER TABLE loyalty_transactions DROP CONSTRAINT IF EXISTS loyalty_transactions_reason_check");
    jdbc.execute("""
        ALTER TABLE loyalty_transactions
        ADD CONSTRAINT loyalty_transactions_reason_check
        CHECK (reason IN ('WELCOME_BONUS', 'EARN_ORDER', 'REDEEM_DISCOUNT', 'REFUND_REDEEM', 'ADJUST'))
        """);
  }
}
