package vn.namthang.order.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Giữ trong order-service (không tách sang payment-service) vì bản gốc sửa Payment +
 * CafeOrder trong CÙNG 1 transaction (OrderService.pay()/markPaidByGateway()) — tách ra
 * sẽ tạo distributed transaction rất dễ vỡ dữ liệu, xem ARCHITECTURE.md mục 2.
 * KHÁC bản gốc: "cashier" không còn @ManyToOne User — thay bằng cashierId (Long) +
 * cashierName (snapshot) vì User thuộc identity-service.
 */
@Entity
@Table(name = "payments")
public class Payment {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @ManyToOne
  @JoinColumn(name = "order_id")
  public CafeOrder order;

  @Enumerated(EnumType.STRING)
  public PaymentMethod method = PaymentMethod.CASH;

  @Enumerated(EnumType.STRING)
  public PaymentStatus status = PaymentStatus.PENDING;

  public BigDecimal amount = BigDecimal.ZERO;

  public Long cashierId;
  public String cashierName;

  public Instant paidAt;
  public Instant createdAt = Instant.now();
}
