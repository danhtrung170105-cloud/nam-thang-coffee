package vn.namthang.order.domain;

import jakarta.persistence.*;

/** Giữ nguyên y hệt bản gốc (vn.namthang.domain.DiningTable). */
@Entity
@Table(name = "dining_tables")
public class DiningTable {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true, nullable = false)
  public String code;

  public String name;
  public int capacity = 4;
  public int floor = 1;

  @Enumerated(EnumType.STRING)
  public TableStatus status = TableStatus.AVAILABLE;

  @Column(unique = true)
  public String qrToken;

  public DiningTable() {}

  public DiningTable(String code, String name, int capacity, String qrToken) {
    this.code = code;
    this.name = name;
    this.capacity = capacity;
    this.qrToken = qrToken;
  }
}
