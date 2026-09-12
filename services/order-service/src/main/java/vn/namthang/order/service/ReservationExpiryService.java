package vn.namthang.order.service;

import vn.namthang.order.domain.BookingStatus;
import vn.namthang.order.domain.TableReservation;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.TableReservationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * MỞ RỘNG (đặt bàn theo khung giờ): bản gốc tự huỷ đặt bàn quá 10 phút kể từ giờ hẹn dựa vào
 * table.status == RESERVED — nhưng ở mô hình mới, tạo đặt bàn KHÔNG còn set
 * table.status = RESERVED nữa (1 bàn có thể có nhiều lượt đặt tương lai không trùng giờ,
 * "còn trống" được tính động qua conflict-check thay vì 1 cờ trạng thái toàn cục — xem
 * TableReservationController), nên điều kiện đó không bao giờ còn đúng và job cũ coi như đã
 * "chết" (không bao giờ chạy). Viết lại để tự đánh dấu NO_SHOW cho các đặt bàn còn CONFIRMED
 * (khách chưa tới check-in) mà đã quá hạn, dựa thẳng vào BookingStatus/startTime thay vì cờ
 * cancelled/table.status cũ. Không đụng tới table.status vì bàn của lượt NO_SHOW này chưa
 * từng bị khoá riêng cho nó.
 */
@Service
public class ReservationExpiryService {
  private static final Logger log = LoggerFactory.getLogger(ReservationExpiryService.class);
  private static final int GRACE_MINUTES = 10;

  private final TableReservationRepository reservations;
  private final OrderEventsProducer events;

  public ReservationExpiryService(TableReservationRepository reservations, OrderEventsProducer events) {
    this.reservations = reservations;
    this.events = events;
  }

  @Scheduled(fixedDelay = 60000)
  public void releaseNoShows() {
    LocalDateTime deadline = LocalDateTime.now().minusMinutes(GRACE_MINUTES);
    reservations.findByCancelledFalse().forEach(reservation -> {
      try {
        if (reservation.status == BookingStatus.CONFIRMED
            && reservation.startTime != null
            && reservation.startTime.isBefore(deadline)) {
          reservation.status = BookingStatus.NO_SHOW;
          reservation.updatedAt = Instant.now();
          reservations.save(reservation);
          events.tableChanged(reservation.table);
          log.info("Tu dong danh dau NO_SHOW cho dat ban {} (hen luc {})", reservation.code, reservation.startTime);
        }
      } catch (RuntimeException ignored) {
        // giu phong cach "best-effort" cua job goc - 1 ban ghi loi khong duoc chan cac ban ghi khac
      }
    });
  }
}
