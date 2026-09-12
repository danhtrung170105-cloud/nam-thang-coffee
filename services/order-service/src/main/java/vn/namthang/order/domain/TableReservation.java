package vn.namthang.order.domain;

import jakarta.persistence.*;
import java.time.Instant;

/** Giữ nguyên y hệt bản gốc (vn.namthang.domain.TableReservation). */
@Entity
@Table(name = "table_reservations")
public class TableReservation {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(unique = true, nullable = false) public String code;
  @ManyToOne(optional = false, fetch = FetchType.EAGER) public DiningTable table;
  @Column(nullable = false) public String customerName;
  @Column(nullable = false) public String phone;
  public String visitDate;
  public String visitTime;
  public int guests;
  @Column(length = 1000) public String note;
  public Instant createdAt = Instant.now();
  public Instant updatedAt = Instant.now();
  public boolean cancelled = false;
}
