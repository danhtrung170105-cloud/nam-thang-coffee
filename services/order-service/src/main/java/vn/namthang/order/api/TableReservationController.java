package vn.namthang.order.api;

import vn.namthang.order.domain.*;
import vn.namthang.order.exception.ApiException;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * MỞ RỘNG (đặt bàn theo khung giờ + kiểm tra xung đột + check-in/hoàn tất/no-show) — bản gốc
 * chỉ đặt 1 mốc giờ và coi 1 bàn có đúng 1 trạng thái RESERVED toàn cục, không cho phép nhiều
 * lượt đặt tương lai không trùng giờ trên cùng 1 bàn, và không có vòng đời khách đến/dùng
 * bàn/hoàn tất. Bản này: 1 bàn CÓ THỂ có nhiều đặt chỗ trong tương lai miễn không chồng lấn
 * khung giờ [startTime, endTime) — kiểm tra qua TableReservationRepository.findOverlapping().
 * table.status KHÔNG còn bị "đặt trước" khoá cứng nữa (bàn vẫn dùng được ngay bây giờ dù có
 * khách đặt giờ khác trong ngày) — chỉ đổi khi check-in (OCCUPIED) / hoàn tất (CLEANING),
 * khớp đúng luồng nghiệp vụ thật. Gia hạn/chuyển bàn/nhắc trước giờ để ở giai đoạn sau.
 */
@RestController
@RequestMapping("/api/reservations")
public class TableReservationController {
  private static final List<BookingStatus> ACTIVE =
      List.of(BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.USING);
  private static final int MIN_DURATION_HOURS = 1;
  private static final int MAX_DURATION_HOURS = 4;

  private final TableReservationRepository reservations;
  private final DiningTableRepository tables;
  private final OrderEventsProducer events;

  public TableReservationController(TableReservationRepository reservations, DiningTableRepository tables,
      OrderEventsProducer events) {
    this.reservations = reservations;
    this.tables = tables;
    this.events = events;
  }

  public record Request(Long tableId, String name, String phone, String date, String time, int durationHours,
      int guests, String note) {}

  public record TableCandidate(Long id, String code, String name, int capacity, int floor) {}

  public record Response(String code, Long tableId, String tableName, int floor, String name, String phone,
      String date, String time, int durationHours, String endTime, int guests, String note,
      String status, boolean canModify) {}

  /** Tìm bàn đủ chỗ và KHÔNG có lượt đặt nào chồng lấn khung giờ khách yêu cầu. */
  @GetMapping("/search-tables")
  public List<TableCandidate> searchTables(@RequestParam String date, @RequestParam String time,
      @RequestParam(defaultValue = "1") int durationHours, @RequestParam(defaultValue = "1") int guests) {
    LocalDateTime start = parseDateTime(date, time);
    LocalDateTime end = start.plusHours(clampDuration(durationHours));
    Set<Long> busy = reservations.findAllOverlapping(start, end, ACTIVE).stream()
        .map(r -> r.table.id)
        .collect(Collectors.toSet());
    return tables.findAll().stream()
        .filter(t -> t.status != TableStatus.UNAVAILABLE)
        .filter(t -> t.capacity >= guests)
        .filter(t -> !busy.contains(t.id))
        .sorted(Comparator.comparing(t -> t.code))
        .map(t -> new TableCandidate(t.id, t.code, t.name, t.capacity, t.floor))
        .toList();
  }

  /** Danh sách đặt bàn cho nhân viên/quản lý (tuỳ chọn lọc theo ngày yyyy-MM-dd). */
  @GetMapping
  @PreAuthorize("hasAnyRole('STAFF','BARISTA','CASHIER','MANAGER','OWNER')")
  public List<Response> list(@RequestParam(required = false) String date) {
    return reservations.findAll().stream()
        .filter(r -> date == null || date.equals(r.visitDate))
        .filter(r -> r.status != BookingStatus.CANCELLED)
        .sorted(Comparator.comparing((TableReservation r) -> r.startTime))
        .map(this::dto)
        .toList();
  }

  @PostMapping
  public Response create(@RequestBody Request body) {
    validate(body);
    int duration = clampDuration(body.durationHours());
    LocalDateTime start = parseDateTime(body.date(), body.time());
    LocalDateTime end = start.plusHours(duration);
    DiningTable table = validTableFor(body.tableId(), body.guests());
    ensureNoConflict(table.id, start, end, null);
    TableReservation r = new TableReservation();
    r.code = newCode();
    r.table = table;
    apply(r, body, start, end, duration);
    r.status = BookingStatus.CONFIRMED;
    reservations.save(r);
    events.tableChanged(table);
    return dto(r);
  }

  @GetMapping("/{code}")
  public Response one(@PathVariable String code) {
    return dto(find(code));
  }

  @PatchMapping("/{code}")
  public Response update(@PathVariable String code, @RequestBody Request body) {
    TableReservation r = editable(code);
    validate(body);
    int duration = clampDuration(body.durationHours());
    LocalDateTime start = parseDateTime(body.date(), body.time());
    LocalDateTime end = start.plusHours(duration);
    DiningTable table = validTableFor(body.tableId(), body.guests());
    ensureNoConflict(table.id, start, end, r.id);
    r.table = table;
    apply(r, body, start, end, duration);
    r.updatedAt = Instant.now();
    reservations.save(r);
    events.tableChanged(table);
    return dto(r);
  }

  @DeleteMapping("/{code}")
  public Response cancel(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status == BookingStatus.CANCELLED) throw new ApiException(HttpStatus.CONFLICT, "Đặt bàn này đã được hủy");
    if (r.status == BookingStatus.USING || r.status == BookingStatus.COMPLETED) {
      throw ApiException.conflict("Không thể hủy khi đã bắt đầu sử dụng bàn");
    }
    r.status = BookingStatus.CANCELLED;
    r.cancelled = true;
    r.updatedAt = Instant.now();
    reservations.save(r);
    events.tableChanged(r.table);
    return dto(r);
  }

  /** Khách đã tới quán — gộp CHECKED_IN + USING làm 1 bước (xem ghi chú ở BookingStatus). */
  @PostMapping("/{code}/check-in")
  @PreAuthorize("hasAnyRole('STAFF','CASHIER','MANAGER','OWNER')")
  public Response checkIn(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.CONFIRMED) {
      throw ApiException.conflict("Chỉ có thể check-in đặt bàn đang ở trạng thái đã xác nhận");
    }
    r.status = BookingStatus.USING;
    r.checkedInAt = Instant.now();
    r.updatedAt = Instant.now();
    r.table.status = TableStatus.OCCUPIED;
    tables.save(r.table);
    reservations.save(r);
    events.tableChanged(r.table);
    return dto(r);
  }

  /** Khách rời quán — nhân viên xác nhận hoàn tất, bàn chuyển sang dọn dẹp. */
  @PostMapping("/{code}/complete")
  @PreAuthorize("hasAnyRole('STAFF','CASHIER','MANAGER','OWNER')")
  public Response complete(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.USING) throw ApiException.conflict("Đặt bàn chưa ở trạng thái đang sử dụng");
    r.status = BookingStatus.COMPLETED;
    r.updatedAt = Instant.now();
    r.table.status = TableStatus.CLEANING;
    tables.save(r.table);
    reservations.save(r);
    events.tableChanged(r.table);
    return dto(r);
  }

  /** Khách không tới — nhân viên đánh dấu thủ công. */
  @PostMapping("/{code}/no-show")
  @PreAuthorize("hasAnyRole('STAFF','CASHIER','MANAGER','OWNER')")
  public Response noShow(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.CONFIRMED) throw ApiException.conflict("Đặt bàn không ở trạng thái chờ khách tới");
    r.status = BookingStatus.NO_SHOW;
    r.updatedAt = Instant.now();
    reservations.save(r);
    events.tableChanged(r.table);
    return dto(r);
  }

  private TableReservation find(String code) {
    return reservations.findByCode(code)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy mã đặt bàn"));
  }

  private TableReservation editable(String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.CONFIRMED) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Chỉ có thể sửa đặt bàn khi đang ở trạng thái đã xác nhận, chưa check-in");
    }
    return r;
  }

  private DiningTable validTableFor(Long tableId, int guests) {
    DiningTable table = tables.findById(tableId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy bàn"));
    if (table.status == TableStatus.UNAVAILABLE) throw ApiException.conflict("Bàn này hiện không thể sử dụng");
    if (table.capacity < guests) throw ApiException.conflict("Bàn không đủ chỗ cho số khách này");
    return table;
  }

  private void ensureNoConflict(Long tableId, LocalDateTime start, LocalDateTime end, Long excludeReservationId) {
    boolean conflict = reservations.findOverlapping(tableId, start, end, ACTIVE).stream()
        .anyMatch(other -> excludeReservationId == null || !other.id.equals(excludeReservationId));
    if (conflict) {
      throw ApiException.conflict("Bàn đã có lượt đặt trong khung giờ này, vui lòng chọn bàn hoặc khung giờ khác");
    }
  }

  private void validate(Request b) {
    if (b == null || b.name() == null || b.name().isBlank() || b.phone() == null || b.phone().isBlank()
        || b.date() == null || b.time() == null || b.guests() < 1) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng điền đủ thông tin đặt bàn");
    }
  }

  private void apply(TableReservation r, Request b, LocalDateTime start, LocalDateTime end, int duration) {
    r.customerName = b.name().trim();
    r.phone = b.phone().trim();
    r.visitDate = b.date();
    r.visitTime = b.time();
    r.guests = b.guests();
    r.note = b.note() == null ? null : b.note().trim();
    r.startTime = start;
    r.endTime = end;
    r.durationHours = duration;
  }

  private int clampDuration(int hours) {
    return Math.min(Math.max(hours, MIN_DURATION_HOURS), MAX_DURATION_HOURS);
  }

  private LocalDateTime parseDateTime(String date, String time) {
    try {
      return LocalDateTime.of(LocalDate.parse(date), LocalTime.parse(time));
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Ngày hoặc giờ không hợp lệ");
    }
  }

  private String newCode() {
    return UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
  }

  private Response dto(TableReservation r) {
    return new Response(r.code, r.table.id, r.table.name, r.table.floor, r.customerName, r.phone,
        r.visitDate, r.visitTime, r.durationHours, r.endTime == null ? null : r.endTime.toString(),
        r.guests, r.note, r.status.name(), r.status == BookingStatus.CONFIRMED);
  }
}
