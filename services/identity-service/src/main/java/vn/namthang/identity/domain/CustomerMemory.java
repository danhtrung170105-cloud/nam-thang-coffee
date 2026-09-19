package vn.namthang.identity.domain;

import jakarta.persistence.*;
import java.time.Instant;

/** Giữ nguyên y hệt bản gốc (vn.namthang.domain.CustomerMemory). */
@Entity
@Table(name = "customer_memories")
public class CustomerMemory {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;
  @ManyToOne(optional = false, fetch = FetchType.EAGER)
  public User author;
  @Column(nullable = false, length = 120)
  public String title;
  @Column(nullable = false, length = 4000)
  public String content;
  @Column(length = 2000000)
  public String imageUrl;
  public Instant createdAt = Instant.now();
  public Instant updatedAt = Instant.now();
  public int likes = 0;
  /** Bài khách gửi hay sửa đều phải được quản lý duyệt trước khi công khai. */
  @Enumerated(EnumType.STRING)
  @Column(length = 20)
  public CustomerMemoryStatus status = CustomerMemoryStatus.PENDING;
}
