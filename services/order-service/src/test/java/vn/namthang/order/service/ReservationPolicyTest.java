package vn.namthang.order.service;

import org.junit.jupiter.api.Test;
import java.time.*;
import static org.junit.jupiter.api.Assertions.*;

class ReservationPolicyTest {
  // UTC 02:00 is 09:00 at the café.
  final ReservationPolicy policy = new ReservationPolicy(Clock.fixed(Instant.parse("2026-12-04T02:00:00Z"), ZoneOffset.UTC));
  @Test void usesVietnamTime() { assertEquals(LocalDateTime.parse("2026-12-04T09:00:00"), policy.now()); }
  @Test void exactThirtyMinuteBoundaryIsAllowed() { assertDoesNotThrow(() -> policy.validate(LocalDateTime.parse("2026-12-04T09:30"), 1, 2)); }
  @Test void rejectsPastAndShortNotice() {
    for (String start : new String[]{"2020-01-01T12:00", "2026-12-04T09:29"})
      assertThrows(IllegalArgumentException.class, () -> policy.validate(LocalDateTime.parse(start), 1, 2));
  }
  @Test void sevenDaysAreAllowedButEightAreNot() {
    assertDoesNotThrow(() -> policy.validate(LocalDateTime.parse("2026-12-11T12:00"), 1, 2));
    assertThrows(IllegalArgumentException.class, () -> policy.validate(LocalDateTime.parse("2026-12-12T12:00"), 1, 2));
  }
  @Test void businessHoursAndDurationAreEnforced() {
    for (String start : new String[]{"2026-12-05T06:59", "2026-12-05T21:30", "2026-12-05T23:00"})
      assertThrows(IllegalArgumentException.class, () -> policy.validate(LocalDateTime.parse(start), 1, 2));
    assertDoesNotThrow(() -> policy.validate(LocalDateTime.parse("2026-12-05T21:00"), 1, 2));
    assertThrows(IllegalArgumentException.class, () -> policy.validate(LocalDateTime.parse("2026-12-05T12:00"), 0, 2));
    assertThrows(IllegalArgumentException.class, () -> policy.validate(LocalDateTime.parse("2026-12-05T12:00"), 5, 2));
  }
}
