package vn.namthang.order.service;

import org.springframework.stereotype.Component;
import java.time.*;

@Component
public class ReservationPolicy {
  public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
  private final Clock clock;
  public ReservationPolicy() { this(Clock.system(ZONE)); }
  public ReservationPolicy(Clock clock) { this.clock = clock.withZone(ZONE); }
  public LocalDateTime now() { return LocalDateTime.now(clock); }
  public void validate(LocalDateTime start, int hours, int guests) {
    if (hours < 1 || hours > 4) throw new IllegalArgumentException("Thời lượng đặt bàn phải từ 1 đến 4 giờ");
    if (guests < 1) throw new IllegalArgumentException("Số khách phải từ 1 trở lên");
    LocalDateTime now = now();
    if (start.isBefore(now.plusMinutes(30))) throw new IllegalArgumentException("Vui lòng đặt trước giờ đến ít nhất 30 phút");
    if (start.toLocalDate().isAfter(now.toLocalDate().plusDays(7))) throw new IllegalArgumentException("Chỉ nhận lịch đặt trong hôm nay và 7 ngày tới");
    validateClosing(start, start.plusHours(hours));
  }
  public void validateClosing(LocalDateTime start, LocalDateTime end) {
    if (!start.toLocalDate().equals(end.toLocalDate()) || start.toLocalTime().isBefore(LocalTime.of(7, 0))
        || end.toLocalTime().isAfter(LocalTime.of(22, 0))) {
      throw new IllegalArgumentException("Thời gian sử dụng bàn phải nằm trong giờ mở cửa 07:00–22:00");
    }
  }
}
