package vn.namthang.order.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;

/** Giữ nguyên y hệt bản gốc (vn.namthang.domain.OrderItem) — đã snapshot tên/giá sẵn nên không cần đổi gì khi Product tách sang catalog-service. */
@Entity
@Table(name = "order_items")
public class OrderItem {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @ManyToOne
  @JoinColumn(name = "order_id")
  @JsonIgnore
  public CafeOrder order;

  public Long productId;
  public String productName;
  public String size;
  public String toppings;
  public String sugar;
  public String ice;
  @Column(length = 500)
  public String note;

  public int quantity = 1;
  public BigDecimal unitPrice = BigDecimal.ZERO;
  public BigDecimal lineTotal = BigDecimal.ZERO;

  @Enumerated(EnumType.STRING)
  public OrderStatus itemStatus = OrderStatus.CONFIRMED;
}
