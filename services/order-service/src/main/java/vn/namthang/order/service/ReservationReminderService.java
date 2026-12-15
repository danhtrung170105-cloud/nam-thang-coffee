package vn.namthang.order.service;

import vn.namthang.order.domain.BookingStatus;
import vn.namthang.order.domain.TableReservation;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.TableReservationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

/**
 * MỚI (nhắc trước giờ hết hạn sử dụng bàn): mỗi phút quét các đặt bàn đang USING sắp hết giờ
 * trong vòng 30 phút tới mà chưa được nhắc (reminderSent = false) — đánh dấu đã nhắc rồi bắn
 * sự kiện tableChanged() để các màn hình khách/nhân viên đang mở tự làm mới và tự tính lại
 * "còn bao lâu" để hiển thị lời nhắc/cảnh báo phù hợp (khớp kiến trúc hiện có: chỉ bắn tín
 * hiệu "hãy tự gọi lại API", không nhồi sẵn nội dung thông báo vào payload Kafka). Khách sẽ
 * thấy lời nhắc "... sẽ kết thúc lúc HH:mm, gia hạn thêm 1 giờ?" ở trang đặt bàn (task #49);
 * nhân viên sẽ thấy cảnh báo bàn sắp trống ở chuông thông báo (task #50).
 */
@Service
public class ReservationReminderService {
  private static final Logger log = LoggerFactory.getLogger(ReservationReminderService.class);
  private static final int REMINDER_MINUTES_BEFORE_END = 30;

  private final TableReservationRepository reservations;
  private final OrderEventsProducer events;

  public ReservationReminderService(TableReservationRepository reservations, OrderEventsProducer events) {
    this.reservations = reservations;
    this.events = events;
  }

  @Scheduled(fixedDelay = 60000)
  public void sendDueReminders() {
    LocalDateTime now = LocalDateTime.now(ReservationPolicy.ZONE);
    LocalDateTime horizon = now.plusMinutes(REMINDER_MINUTES_BEFORE_END);
    List<TableReservation> due = reservations.findByStatusAndEndTimeBetweenAndReminderSentFalse(
        BookingStatus.USING, now, horizon);
    for (TableReservation r : due) {
      try {
        r.reminderSent = true;
        reservations.save(r);
        events.tableChanged(r.table);
        log.info("Da nhac ban {} (dat cho {}) sap het gio luc {}", r.table.code, r.code, r.endTime);
      } catch (RuntimeException ex) {
        log.warn("Loi khi xu ly nhac gio cho dat ban {}: {}", r.code, ex.getMessage());
      }
    }
  }
}
