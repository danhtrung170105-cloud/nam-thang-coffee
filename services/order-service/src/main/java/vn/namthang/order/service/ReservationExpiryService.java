package vn.namthang.order.service;

import vn.namthang.order.domain.TableStatus;
import vn.namthang.order.domain.TableReservation;
import vn.namthang.order.repo.TableReservationRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.time.*;

/** Giữ nguyên y hệt bản gốc (vn.namthang.service.ReservationExpiryService). */
@Service
public class ReservationExpiryService {
  private final TableReservationRepository reservations;
  public ReservationExpiryService(TableReservationRepository reservations) { this.reservations = reservations; }

  @Scheduled(fixedDelay = 60000)
  public void releaseNoShows() {
    Instant now = Instant.now();
    reservations.findByCancelledFalse().forEach(reservation -> {
      try {
        Instant deadline = LocalDateTime.parse(reservation.visitDate + "T" + reservation.visitTime).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant().plus(Duration.ofMinutes(10));
        if (!now.isBefore(deadline) && reservation.table.status == TableStatus.RESERVED) {
          reservation.cancelled = true;
          reservation.updatedAt = now;
          reservation.table.status = TableStatus.AVAILABLE;
          reservations.save(reservation);
        }
      } catch (RuntimeException ignored) { }
    });
  }
}
