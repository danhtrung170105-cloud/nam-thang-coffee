package vn.namthang.order.repo;

import vn.namthang.order.domain.BookingStatus;
import vn.namthang.order.domain.TableReservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface TableReservationRepository extends JpaRepository<TableReservation, Long> {
  Optional<TableReservation> findByCode(String code);
  List<TableReservation> findByCancelledFalse();
  List<TableReservation> findByCustomerIdAndStatusIn(Long customerId, List<BookingStatus> statuses);
  List<TableReservation> findByTable_IdAndStatusIn(Long tableId, List<BookingStatus> statuses);

  /** Đặt bàn đang "sống" của 1 bàn cụ thể, chồng lấn khung giờ nửa-mở [start, end). */
  @Query("select r from TableReservation r where r.table.id = :tableId and r.status in :active "
      + "and r.startTime < :end and r.endTime > :start")
  List<TableReservation> findOverlapping(@Param("tableId") Long tableId, @Param("start") LocalDateTime start,
      @Param("end") LocalDateTime end, @Param("active") List<BookingStatus> active);

  /** Toàn bộ đặt bàn đang "sống" chồng lấn khung giờ — dùng để lọc nhanh bàn còn trống. */
  @Query("select r from TableReservation r where r.status in :active and r.startTime < :end and r.endTime > :start")
  List<TableReservation> findAllOverlapping(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end,
      @Param("active") List<BookingStatus> active);

  /** Dùng cho job nhắc trước khi hết giờ (giai đoạn sau) — reminderSent tránh nhắc trùng. */
  List<TableReservation> findByStatusAndEndTimeBetweenAndReminderSentFalse(BookingStatus status, LocalDateTime from, LocalDateTime to);
}
