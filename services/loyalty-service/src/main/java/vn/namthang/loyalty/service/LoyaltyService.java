package vn.namthang.loyalty.service;

import vn.namthang.loyalty.domain.LoyaltyBalance;
import vn.namthang.loyalty.domain.LoyaltyReason;
import vn.namthang.loyalty.domain.LoyaltyTransaction;
import vn.namthang.loyalty.exception.ApiException;
import vn.namthang.loyalty.repo.LoyaltyBalanceRepository;
import vn.namthang.loyalty.repo.LoyaltyTransactionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Tương đương bản gốc (vn.namthang.service.LoyaltyService) — công thức tích/đổi điểm
 * GIỮ NGUYÊN 100% (1 điểm / 10.000đ chi tiêu; 100 điểm = 10.000đ giảm giá), chỉ khác chỗ
 * lưu trữ: thay vì mutate User.loyaltyPoints, giờ đọc/ghi bảng LoyaltyBalance riêng.
 */
@Service
public class LoyaltyService {
  private static final BigDecimal POINT_UNIT = BigDecimal.valueOf(10_000);
  /** Quà chào mừng một lần cho mỗi tài khoản chưa từng có số dư điểm. */
  public static final int WELCOME_POINTS = 50;
  public static final int POINTS_PER_DISCOUNT_UNIT = 100;
  public static final BigDecimal DISCOUNT_PER_100_POINTS = BigDecimal.valueOf(10_000);

  private final LoyaltyTransactionRepository transactions;
  private final LoyaltyBalanceRepository balances;

  public LoyaltyService(LoyaltyTransactionRepository transactions, LoyaltyBalanceRepository balances) {
    this.transactions = transactions;
    this.balances = balances;
  }

  @Transactional
  public int balanceOf(Long userId) {
    return balances.findById(userId).map(b -> b.points).orElseGet(() -> createWelcomeBalance(userId));
  }

  @Transactional
  public void earnFromOrder(Long userId, BigDecimal orderTotal, Long orderId) {
    if (userId == null) return;
    // Kafka chạy theo cơ chế at-least-once: sau khi service restart hoặc acknowledge
    // thất bại, cùng event COMPLETED có thể quay lại. Không được cộng điểm lần hai.
    if (orderId != null && transactions.existsByUserIdAndOrderIdAndReason(userId, orderId, LoyaltyReason.EARN_ORDER)) return;
    int earned = orderTotal.divide(POINT_UNIT, 0, RoundingMode.DOWN).intValue();
    if (earned <= 0) return;
    applyDelta(userId, earned, LoyaltyReason.EARN_ORDER, orderId);
  }

  @Transactional
  public int redeem(Long userId, int points, Long orderId) {
    if (points < POINTS_PER_DISCOUNT_UNIT || points % POINTS_PER_DISCOUNT_UNIT != 0) {
      throw new IllegalArgumentException("Điểm đổi phải là bội số của 100 điểm");
    }
    if (balanceOf(userId) < points) throw new IllegalArgumentException("Không đủ điểm để đổi");
    applyDelta(userId, -points, LoyaltyReason.REDEEM_DISCOUNT, orderId);
    return points;
  }

  /**
   * Hoàn lại điểm khi một đơn có dùng điểm bị hủy. Một đơn chỉ được hoàn đúng một lần,
   * kể cả khi thao tác hủy bị gửi lại do lỗi mạng hoặc retry giữa các service.
   */
  @Transactional
  public void refundRedeemedPoints(Long userId, int points, Long orderId) {
    if (userId == null || points <= 0 || orderId == null) return;
    if (transactions.existsByUserIdAndOrderIdAndReason(userId, orderId, LoyaltyReason.REFUND_REDEEM)) return;
    applyDelta(userId, points, LoyaltyReason.REFUND_REDEEM, orderId);
  }

  public BigDecimal discountForPoints(int points) {
    return DISCOUNT_PER_100_POINTS
        .multiply(BigDecimal.valueOf(points))
        .divide(BigDecimal.valueOf(POINTS_PER_DISCOUNT_UNIT), 0, RoundingMode.DOWN);
  }

  private void applyDelta(Long userId, int delta, LoyaltyReason reason, Long orderId) {
    LoyaltyBalance balance = balances.findById(userId).orElseGet(() -> new LoyaltyBalance(userId));
    balance.points += delta;
    if (balance.points < 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Điểm không đủ");
    balances.save(balance);

    LoyaltyTransaction tx = new LoyaltyTransaction();
    tx.userId = userId;
    tx.points = delta;
    tx.reason = reason;
    tx.orderId = orderId;
    transactions.save(tx);
  }

  private int createWelcomeBalance(Long userId) {
    LoyaltyBalance balance = new LoyaltyBalance(userId);
    balance.points = WELCOME_POINTS;
    balances.save(balance);

    LoyaltyTransaction welcome = new LoyaltyTransaction();
    welcome.userId = userId;
    welcome.points = WELCOME_POINTS;
    welcome.reason = LoyaltyReason.WELCOME_BONUS;
    transactions.save(welcome);
    return WELCOME_POINTS;
  }
}
