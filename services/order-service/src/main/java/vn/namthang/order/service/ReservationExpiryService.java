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
 * Sau 15 phút khách chưa đến, quán cần được cảnh báo nhưng không tự huỷ lượt đặt: thu ngân
 * là người biết khách có đang trên đường, nên phải xác nhận "Khách đã đến" hoặc chủ động
 * chọn "Hủy do không đến". Job này chỉ gắn cờ cảnh báo và phát sự kiện realtime.
 */
@Service
public class ReservationExpiryService {
  private static final Logger log = LoggerFactory.getLogger(ReservationExpiryService.class);
  private static final int GRACE_MINUTES = 15;

  private final TableReservationRepository reservations;
  private final OrderEventsProducer events;

  public ReservationExpiryService(TableReservationRepository reservations, OrderEventsProducer events) {
    this.reservations = reservations;
    this.events = events;
  }

  @Scheduled(fixedDelay = 60000)
  public void flagLateArrivals() {
    LocalDateTime deadline = LocalDateTime.now(ReservationPolicy.ZONE).minusMinutes(GRACE_MINUTES);
    reservations.findByCancelledFalse().forEach(reservation -> {
      try {
        if (reservation.status == BookingStatus.CONFIRMED
            && !reservation.arrivalAttentionSent
            && reservation.startTime != null
            && reservation.startTime.isBefore(deadline)) {
          reservation.arrivalAttentionSent = true;
          reservation.updatedAt = Instant.now();
          reservations.save(reservation);
          events.tableChanged(reservation.table);
          log.info("Can thu ngan xu ly dat ban {}: khach chua den sau {} phut (hen luc {})",
              reservation.code, GRACE_MINUTES, reservation.startTime);
        }
      } catch (RuntimeException ignored) {
        // giu phong cach "best-effort" cua job goc - 1 ban ghi loi khong duoc chan cac ban ghi khac
      }
    });
  }
}
