package vn.namthang.inventory.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Lịch sử nhập kho. KHÁC bản gốc: "performedBy" không còn là @ManyToOne User (User nay
 * thuộc identity-service) — lưu snapshot "performedById/performedByName/performedByRole"
 * (giống cách order-service snapshot productName trong OrderItem ở bản gốc), NHƯNG vẫn
 * lộ ra JSON dưới dạng object lồng nhau "performedBy": {id, fullName, role} qua getter
 * @JsonProperty bên dưới — vì frontend (InventoryManagement.jsx) đọc trực tiếp
 * "m.performedBy.fullName" và "m.performedBy.role", không được đổi shape JSON.
 */
@Entity
@Table(name = "stock_movements")
public class StockMovement {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @ManyToOne
  public Ingredient ingredient;

  public BigDecimal amount = BigDecimal.ZERO;
  public String note;

  @Column(name = "performed_by_id")
  public Long performedById;
  @Column(name = "performed_by_name")
  public String performedByName;
  @Column(name = "performed_by_role")
  public String performedByRole;

  public Instant createdAt = Instant.now();

  public StockMovement() {}

  public record PerformedBySummary(Long id, String fullName, String role) {}

  @JsonProperty("performedBy")
  public PerformedBySummary getPerformedBy() {
    return performedById == null ? null : new PerformedBySummary(performedById, performedByName, performedByRole);
  }
}
