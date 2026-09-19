package vn.namthang.order.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDateTime;

/**
 * MỞ RỘNG (đặt bàn theo khung giờ): thêm startTime/endTime/durationHours để kiểm tra xung
 * đột theo khung giờ thay vì chỉ dựa vào table.status như bản gốc — nhờ vậy 1 bàn có thể có
 * nhiều lượt đặt trong tương lai miễn không trùng giờ. status theo dõi vòng đời đầy đủ (xem
 * BookingStatus) thay cho cờ "cancelled" boolean đơn thuần trước đây (vẫn giữ "cancelled" để
 * tương thích ngược, luôn đồng bộ với status == CANCELLED).
 */
@Entity
@Table(name = "table_reservations")
public class TableReservation {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(unique = true, nullable = false) public String code;
  @ManyToOne(optional = false, fetch = FetchType.EAGER) public DiningTable table;
  /** Tài khoản sở hữu lượt đặt; không dùng mã lưu trên trình duyệt làm quyền truy cập. */
  @Column(name = "customer_id") public Long customerId;
  @Column(nullable = false) public String customerName;
  @Column(nullable = false) public String phone;
  public String visitDate;
  public String visitTime;
  public int guests;
  @Column(length = 1000) public String note;
  public Instant createdAt = Instant.now();
  public Instant updatedAt = Instant.now();
  public boolean cancelled = false;

  @Enumerated(EnumType.STRING)
  public BookingStatus status = BookingStatus.CONFIRMED;
  public int durationHours = 1;
  public LocalDateTime startTime;
  public LocalDateTime endTime;
  public Instant checkedInAt;
  /** Đã quá 15 phút từ giờ hẹn nhưng chưa check-in: cần thu ngân quyết định xử lý. */
  /**
   * The database can already contain reservations when this field is introduced.
   * PostgreSQL needs a default while adding a non-null column so those existing
   * rows receive a value during Hibernate's schema update.
   */
  @Column(nullable = false, columnDefinition = "boolean default false")
  public boolean arrivalAttentionSent = false;
  public boolean reminderSent = false;
}
