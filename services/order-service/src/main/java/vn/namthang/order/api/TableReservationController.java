package vn.namthang.order.api;

import vn.namthang.order.domain.*;
import vn.namthang.order.exception.ApiException;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.*;
import vn.namthang.order.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * MỞ RỘNG (đặt bàn theo khung giờ + kiểm tra xung đột + check-in/hoàn tất/no-show + gia hạn/
 * chuyển bàn) — bản gốc chỉ đặt 1 mốc giờ và coi 1 bàn có đúng 1 trạng thái RESERVED toàn cục,
 * không cho phép nhiều lượt đặt tương lai không trùng giờ trên cùng 1 bàn, và không có vòng đời
 * khách đến/dùng bàn/hoàn tất. Bản này: 1 bàn CÓ THỂ có nhiều đặt chỗ trong tương lai miễn không
 * chồng lấn khung giờ [startTime, endTime) — kiểm tra qua TableReservationRepository.findOverlapping().
 * table.status KHÔNG còn bị "đặt trước" khoá cứng nữa (bàn vẫn dùng được ngay bây giờ dù có
 * khách đặt giờ khác trong ngày) — chỉ đổi khi check-in (OCCUPIED) / hoàn tất (CLEANING),
 * khớp đúng luồng nghiệp vụ thật. Nhắc trước giờ để ở giai đoạn sau (task #48).
 */
@RestController
@RequestMapping("/api/reservations")
public class TableReservationController {
  private static final List<BookingStatus> ACTIVE =
      List.of(BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.USING);
  // FIX (bàn đang có khách vãng lai ngồi nhưng vẫn hiện "còn trống"): candidateTables()/
  // ensureNoConflict() trước đây CHỈ kiểm tra chồng lấn với các TableReservation khác, không
  // biết gì về CafeOrder (đơn dine-in quét QR, không đi qua bước đặt bàn) đang mở trên cùng
  // bàn đó ngay lúc này -> khách đặt online cho khung giờ bắt đầu ngay bây giờ vẫn thấy bàn
  // đang có người ngồi là "còn trống". Chỉ áp dụng khi khung giờ khách chọn phủ thời điểm
  // hiện tại (coversNow) vì với khung giờ trong tương lai không thể biết trước bàn có còn
  // khách ngồi hay không.
  private static final Set<OrderStatus> ACTIVE_ORDER_STATUSES =
      EnumSet.of(OrderStatus.CREATED, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.SERVED);
  private static final int MIN_DURATION_HOURS = 1;
  private static final int MAX_DURATION_HOURS = 4;
  private static final int EXTENSION_HOURS = 1;
  private static final DateTimeFormatter HHMM = DateTimeFormatter.ofPattern("HH:mm");

  private final TableReservationRepository reservations;
  private final DiningTableRepository tables;
  private final OrderRepository orders;
  private final OrderEventsProducer events;
  private final vn.namthang.order.service.ReservationPolicy policy;
  private final org.springframework.jdbc.core.JdbcTemplate jdbc;

  public TableReservationController(TableReservationRepository reservations, DiningTableRepository tables,
      OrderRepository orders, OrderEventsProducer events, vn.namthang.order.service.ReservationPolicy policy, org.springframework.jdbc.core.JdbcTemplate jdbc) {
    this.reservations = reservations;
    this.tables = tables;
    this.orders = orders;
    this.events = events;
    this.policy = policy;
    this.jdbc = jdbc;
  }

  public record Request(Long tableId, String name, String phone, String date, String time, int durationHours,
      int guests, String note, String currentTableCode) {}

  /** Thông tin liên hệ vẫn có thể cần chỉnh khi khách đã ngồi tại quán. Không cho đổi
   * bàn, khung giờ hoặc số khách ở bước này vì chúng gắn với phiên phục vụ đang mở. */
  public record ContactRequest(String name, String phone, String note) {}

  public record TableCandidate(Long id, String code, String name, int capacity, int floor) {}
  public record TableSchedule(Long tableId, LocalDateTime startTime, LocalDateTime endTime) {}

  /** Public seating information only; never expose reservation owners or contact details. */
  @GetMapping("/table-schedule")
  public List<TableSchedule> tableSchedule() {
    LocalDateTime now = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
    return reservations.findAll().stream()
        .filter(r -> ACTIVE.contains(r.status) && r.endTime != null && r.endTime.isAfter(now))
        .filter(r -> r.table != null && r.startTime != null)
        .sorted(Comparator.comparing(r -> r.startTime))
        .map(r -> new TableSchedule(r.table.id, r.startTime, r.endTime)).toList();
  }

  public record Response(String code, Long tableId, String tableCode, String tableName, int floor, String name, String phone,
      String date, String time, int durationHours, String endTime, int guests, String note,
      String status, boolean canModify, boolean reminderSent, boolean arrivalAttentionSent) {}

  /**
   * MỚI: kết quả 1 yêu cầu gia hạn. result = "EXTENDED" (đã gia hạn ngay trên bàn hiện tại),
   * "SWITCH_SUGGESTED" (bàn hiện tại bận, có bàn khác phù hợp — cần khách xác nhận qua
   * /switch-table), hoặc "NO_TABLE_AVAILABLE" (không còn bàn nào phù hợp, từ chối gia hạn).
   */
  public record ExtendResult(String result, Response reservation, TableCandidate suggestedTable, String message) {}

  /** Tìm bàn đủ chỗ và KHÔNG có lượt đặt nào chồng lấn khung giờ khách yêu cầu. */
  @GetMapping("/search-tables")
  public List<TableCandidate> searchTables(@RequestParam String date, @RequestParam String time,
      @RequestParam(defaultValue = "1") int durationHours, @RequestParam(defaultValue = "1") int guests) {
    LocalDateTime start = parseDateTime(date, time);
    policy.validate(start, durationHours, guests);
    LocalDateTime end = start.plusHours(clampDuration(durationHours));
    return candidateTables(null, start, end, guests);
  }

  /** Danh sách đặt bàn cho nhân viên/quản lý (tuỳ chọn lọc theo ngày yyyy-MM-dd). */
  @GetMapping
  @PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
  public List<Response> list(@RequestParam(required = false) String date) {
    return reservations.findAll().stream()
        .filter(r -> date == null || date.equals(r.visitDate))
        .filter(r -> r.status != BookingStatus.CANCELLED)
        .sorted(Comparator.comparing((TableReservation r) -> r.startTime))
        .map(this::dto)
        .toList();
  }

  // FIX (race điều kiện đặt bàn): bọc @Transactional + khóa hàng của bàn (xem
  // DiningTableRepository.findByCodeForUpdate/findByIdForUpdate qua validTableFor) để 2 khách
  // cùng đặt trùng bàn/khung giờ gần như đồng thời không thể cùng đọc "chưa có ai đặt" trước khi
  // cả hai lưu xong — request thứ hai luôn phải đợi request thứ nhất commit rồi đọc lại đúng.
  @Transactional
  @PostMapping
  public Response create(@RequestBody Request body, @AuthenticationPrincipal CurrentUser principal) {
    validate(body);
    int duration = clampDuration(body.durationHours());
    LocalDateTime start = parseDateTime(body.date(), body.time());
    LocalDateTime end = start.plusHours(duration);
    Long customerId = requireSignedIn(principal);
    lockCustomer(customerId);
    ensureCustomerSchedule(customerId, start, end, null);
    DiningTable table = validTableFor(body.tableId(), body.guests());
    ensureNoConflict(table, start, end, null);
    TableReservation r = new TableReservation();
    r.code = newCode();
    r.customerId = customerId;
    r.table = table;
    apply(r, body, start, end, duration);
    r.status = BookingStatus.CONFIRMED;
    reservations.save(r);
    // FIX (bàn bị khoá vĩnh viễn sau 1 lượt đặt): trước đây đặt table.status = RESERVED ở đây
    // khiến bàn không thể đặt thêm cho bất kỳ ngày/giờ nào khác (validTableFor coi RESERVED là
    // "đã bị giữ") và các trang khác (Checkout, sơ đồ quản trị) đọc status tĩnh này lẫn với
    // tình trạng "đang có khách ngay bây giờ". table.status giờ CHỈ phản ánh tình trạng vật lý
    // tại chỗ (OCCUPIED/PAYMENT_PENDING/CLEANING do check-in/đơn hàng gây ra) — không đổi khi
    // khách chỉ mới GIỮ CHỖ trước. Nguồn sự thật cho "bàn nào đã có ai đặt" là chính bảng đặt
    // bàn (tra qua /reservations, /reservations/search-tables), không phải cột status tĩnh này.
    events.tableChanged(table);
    return dto(r);
  }

  @GetMapping("/{code}")
  public Response one(@PathVariable String code, @AuthenticationPrincipal CurrentUser principal) {
    return dto(findOwnedByCustomer(code, principal));
  }

  /** Nguồn sự thật cho trang khách: không phụ thuộc mã đặt bàn còn sót lại trong trình duyệt. */
  @GetMapping("/mine/active")
  public Response mineActive(@AuthenticationPrincipal CurrentUser principal) {
    Long customerId = requireSignedIn(principal);
    return reservations.findByCustomerIdAndStatusIn(customerId, ACTIVE).stream()
        // Nếu khách đang dùng một bàn thì luôn ưu tiên hiện đúng bàn đó trước lịch hẹn tương lai.
        .sorted(Comparator.comparingInt((TableReservation r) -> r.status == BookingStatus.USING ? 0
            : r.status == BookingStatus.CHECKED_IN ? 1 : 2).thenComparing(r -> r.startTime))
        .map(this::dto)
        .findFirst()
        .orElse(null);
  }

  @Transactional
  @PatchMapping("/{code}")
  public Response update(@PathVariable String code, @RequestBody Request body, @AuthenticationPrincipal CurrentUser principal) {
    lockCustomer(requireSignedIn(principal));
    TableReservation r = editableOwnedByCustomer(code, principal);
    validate(body);
    int duration = clampDuration(body.durationHours());
    LocalDateTime start = parseDateTime(body.date(), body.time());
    LocalDateTime end = start.plusHours(duration);
    ensureCustomerSchedule(r.customerId, start, end, r.id);
    DiningTable previousTable = r.table;
    DiningTable table = validTableFor(body.tableId(), body.guests());
    ensureNoConflict(table, start, end, r.id);
    r.table = table;
    apply(r, body, start, end, duration);
    r.updatedAt = Instant.now();
    reservations.save(r);
    // Chỉ mới GIỮ CHỖ trước nên không đổi status vật lý của bàn (xem ghi chú ở create()) —
    // vẫn bắn sự kiện để các trang đang mở (sơ đồ đặt bàn, sơ đồ quản trị) tự tải lại đúng
    // danh sách bàn còn trống cho khung giờ mới.
    if (!previousTable.id.equals(table.id)) {
      events.tableChanged(previousTable);
      events.tableChanged(table);
    }
    return dto(r);
  }

  @Transactional
  @PatchMapping("/{code}/contact")
  public Response updateContact(@PathVariable String code, @RequestBody ContactRequest body,
      @AuthenticationPrincipal CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.CONFIRMED && r.status != BookingStatus.CHECKED_IN && r.status != BookingStatus.USING) {
      throw new ApiException(HttpStatus.CONFLICT, "Lượt đặt bàn này không còn hiệu lực để chỉnh sửa");
    }
    if (body == null || body.name() == null || body.name().isBlank() || body.phone() == null || body.phone().isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng nhập họ tên và số điện thoại");
    }
    r.customerName = body.name().trim();
    validatePhone(body.phone());
    r.phone = body.phone().trim();
    r.note = body.note() == null ? "" : body.note().trim();
    r.updatedAt = Instant.now();
    reservations.save(r);
    return dto(r);
  }

  @Transactional
  @DeleteMapping("/{code}")
  public Response cancel(@PathVariable String code, @AuthenticationPrincipal CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.CONFIRMED) throw ApiException.conflict("Chỉ có thể tự hủy lịch chưa check-in. Vui lòng liên hệ nhân viên");
    r.status = BookingStatus.CANCELLED;
    r.cancelled = true;
    r.updatedAt = Instant.now();
    reservations.save(r);
    // Nếu khách đang dùng bàn, phiên gọi món vẫn còn mở và đang giữ trạng thái OCCUPIED.
    // Chỉ hủy lịch hẹn, tuyệt đối không giải phóng nhầm bàn cho khách khác.
    // Only cancel the appointment; preserve any live occupants of this table.
    events.tableChanged(r.table);
    return dto(r);
  }

  /** Khách đã tới quán — gộp CHECKED_IN + USING làm 1 bước (xem ghi chú ở BookingStatus). */
  @Transactional
  @PostMapping("/{code}/check-in")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public Response checkIn(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.CONFIRMED) {
      throw ApiException.conflict("Chỉ có thể check-in đặt bàn đang ở trạng thái đã xác nhận");
    }
    DiningTable liveTable = tables.findByIdForUpdate(r.table.id).orElseThrow();
    LocalDateTime now = policy.now();
    if (now.isBefore(r.startTime.minusMinutes(15)) || !now.isBefore(r.endTime)) {
      throw ApiException.conflict("Chỉ check-in từ 15 phút trước giờ hẹn đến trước giờ kết thúc");
    }
    if (liveTable.status != TableStatus.AVAILABLE || hasActiveDineInOrder(liveTable.id)
        || reservations.findByTable_IdAndStatusIn(liveTable.id, List.of(BookingStatus.USING, BookingStatus.CHECKED_IN))
            .stream().anyMatch(other -> !other.id.equals(r.id))) {
      throw ApiException.conflict("Bàn chưa trống hoặc chưa dọn. Vui lòng xử lý bàn trước khi check-in");
    }
    r.table = liveTable;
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
  @Transactional
  @PostMapping("/{code}/complete")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public Response complete(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.USING) throw ApiException.conflict("Đặt bàn chưa ở trạng thái đang sử dụng");
    tables.findByIdForUpdate(r.table.id);
    if (hasActiveDineInOrder(r.table.id)) throw ApiException.conflict("Vui lòng hoàn tất các đơn tại bàn trước khi kết thúc phiên");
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
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public Response noShow(@PathVariable String code) {
    TableReservation r = find(code);
    if (r.status != BookingStatus.CONFIRMED) throw ApiException.conflict("Đặt bàn không ở trạng thái chờ khách tới");
    if (!r.arrivalAttentionSent) {
      throw ApiException.conflict("Chỉ có thể hủy do không đến sau khi khách trễ quá 15 phút");
    }
    r.status = BookingStatus.NO_SHOW;
    r.updatedAt = Instant.now();
    reservations.save(r);
    // No-show does not change the live table state.
    events.tableChanged(r.table);
    return dto(r);
  }

  /**
   * MỚI (gia hạn): mỗi lần gia hạn thêm đúng 1 giờ (EXTENSION_HOURS). Ưu tiên gia hạn ngay
   * trên bàn hiện tại nếu bàn còn trống cho khung giờ thêm; nếu bàn hiện tại đã có lượt đặt
   * kế tiếp chồng vào khung giờ thêm thì KHÔNG từ chối ngay — tự tìm 1 bàn khác còn trống,
   * đủ chỗ, cho khung giờ đó và trả về để khách xác nhận chuyển bàn qua /switch-table. Chỉ
   * khi không tìm được bàn nào phù hợp mới từ chối gia hạn.
   */
  @Transactional
  @PostMapping("/{code}/extend")
  public ExtendResult extend(@PathVariable String code, @AuthenticationPrincipal CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.USING) {
      throw ApiException.conflict("Chỉ có thể gia hạn khi đang sử dụng bàn");
    }
    // Khóa hàng của bàn để việc kiểm tra "bàn hiện tại còn trống cho khung giờ gia hạn" và
    // ghi kết quả là nguyên tử — tránh chồng lấn với 1 lượt đặt/gia hạn/chuyển bàn khác đang
    // xử lý song song trên đúng bàn này.
    tables.findByIdForUpdate(r.table.id);
    LocalDateTime oldEnd = r.endTime;
    LocalDateTime newEnd = oldEnd.plusHours(EXTENSION_HOURS);
    policy.validateClosing(r.startTime, newEnd);
    boolean currentTableFree = reservations.findOverlapping(r.table.id, oldEnd, newEnd.plusMinutes(15), ACTIVE).stream()
        .allMatch(other -> other.id.equals(r.id));
    if (currentTableFree) {
      r.endTime = newEnd;
      r.durationHours += EXTENSION_HOURS;
      r.updatedAt = Instant.now();
      reservations.save(r);
      return new ExtendResult("EXTENDED", dto(r), null,
          "Gia hạn thành công. Bạn có thể tiếp tục sử dụng bàn đến " + newEnd.format(HHMM) + ".");
    }
    List<TableCandidate> alternatives = candidateTables(r.table.id, oldEnd, newEnd, r.guests);
    if (!alternatives.isEmpty()) {
      return new ExtendResult("SWITCH_SUGGESTED", dto(r), alternatives.get(0),
          "Bàn hiện tại của bạn đã có lịch đặt tiếp theo lúc " + oldEnd.format(HHMM)
              + ". Hiện có bàn khác phù hợp để bạn tiếp tục sử dụng. Bạn có muốn chuyển bàn không?");
    }
    return new ExtendResult("NO_TABLE_AVAILABLE", dto(r), null,
        "Bàn của bạn có lịch đặt tiếp theo lúc " + oldEnd.format(HHMM)
            + ". Hiện chưa có bàn trống phù hợp để hỗ trợ chuyển bàn. Cảm ơn bạn đã thông cảm và vui lòng hoàn tất sử dụng bàn trước "
            + oldEnd.format(HHMM) + ".");
  }

  /**
   * MỚI (chuyển bàn): khách xác nhận chuyển sang bàn do /extend gợi ý. Kiểm tra lại xung đột
   * ngay tại thời điểm xác nhận (phòng trường hợp bàn gợi ý vừa bị người khác giữ mất) trước
   * khi commit — tránh 2 khách cùng được gợi ý 1 bàn rồi cùng xác nhận. Bàn cũ chuyển sang
   * CLEANING (đã dùng xong, cần dọn cho lượt đặt kế tiếp), bàn mới chuyển sang OCCUPIED.
   */
  @Transactional
  @PostMapping("/{code}/switch-table")
  public ExtendResult switchTable(@PathVariable String code, @RequestParam Long tableId, @AuthenticationPrincipal CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.USING) {
      throw ApiException.conflict("Chỉ có thể chuyển bàn khi đang sử dụng bàn");
    }
    DiningTable newTable = validTableFor(tableId, r.guests);
    if (newTable.id.equals(r.table.id)) {
      throw ApiException.conflict("Bàn mới phải khác bàn đang sử dụng");
    }
    LocalDateTime oldEnd = r.endTime;
    LocalDateTime newEnd = oldEnd.plusHours(EXTENSION_HOURS);
    policy.validateClosing(r.startTime, newEnd);
    ensureNoConflict(newTable, oldEnd, newEnd, r.id);
    DiningTable oldTable = r.table;
    r.table = newTable;
    r.endTime = newEnd;
    r.durationHours += EXTENSION_HOURS;
    r.updatedAt = Instant.now();
    oldTable.status = TableStatus.CLEANING;
    newTable.status = TableStatus.OCCUPIED;
    tables.save(oldTable);
    tables.save(newTable);
    reservations.save(r);
    events.tableChanged(oldTable);
    events.tableChanged(newTable);
    return new ExtendResult("EXTENDED", dto(r), null,
        "Đã chuyển sang bàn " + newTable.code + ". Bạn có thể tiếp tục sử dụng bàn đến " + newEnd.format(HHMM) + ".");
  }

  /** Đổi vị trí trong khi khách đang phục vụ: chuyển đồng thời lịch hẹn và đơn tại quán,
   * để thực đơn, đặt bàn và màn hình nhân viên luôn cùng một mã bàn. */
  @Transactional
  @PostMapping("/{code}/move-table")
  public Response moveTable(@PathVariable String code, @RequestParam Long tableId,
      @AuthenticationPrincipal CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.USING) {
      throw ApiException.conflict("Chỉ có thể đổi vị trí khi đang sử dụng bàn");
    }
    DiningTable oldTable = r.table;
    DiningTable newTable = validTableFor(tableId, r.guests);
    if (newTable.id.equals(oldTable.id)) {
      throw ApiException.conflict("Vui lòng chọn một bàn khác vị trí hiện tại");
    }
    ensureNoConflict(newTable, r.startTime, r.endTime, r.id);
    List<CafeOrder> activeOrders = orders.findByCustomerIdOrderByCreatedAtDesc(requireSignedIn(principal)).stream()
        .filter(order -> order.orderType == OrderType.DINE_IN
            && order.table != null
            && oldTable.id.equals(order.table.id)
            && ACTIVE_ORDER_STATUSES.contains(order.status))
        .toList();
    if (activeOrders.isEmpty()) {
      throw ApiException.conflict("Không tìm thấy phiên gọi món đang mở tại bàn hiện tại");
    }
    // Khách chỉ tự đổi vị trí trước khi pha chế xác nhận bắt đầu, hoặc khi toàn bộ món
    // đã pha xong. Chỉ cần một món đang PREPARING là phải nhờ nhân viên để tránh giao nhầm bàn.
    boolean isBrewing = activeOrders.stream().anyMatch(order -> order.status == OrderStatus.PREPARING
        || order.items.stream().anyMatch(item -> item.itemStatus == OrderStatus.PREPARING));
    if (isBrewing) {
      throw ApiException.conflict("Đơn đã được xác nhận pha chế. Vui lòng báo nhân viên hỗ trợ đổi vị trí để tránh giao nhầm món.");
    }
    activeOrders.forEach(order -> {
      order.table = newTable;
      order.updatedAt = Instant.now();
    });
    r.table = newTable;
    r.updatedAt = Instant.now();
    // Đổi vị trí khi đang gọi món giữ nguyên cùng một phiên, nên bàn cũ được trả lại
    // ngay. Không dùng CLEANING để vẫn tương thích database cũ chưa có trạng thái này.
    oldTable.status = TableStatus.AVAILABLE;
    newTable.status = TableStatus.OCCUPIED;
    orders.saveAll(activeOrders);
    tables.save(oldTable);
    tables.save(newTable);
    reservations.save(r);
    events.tableChanged(oldTable);
    events.tableChanged(newTable);
    activeOrders.forEach(events::orderChanged);
    return dto(r);
  }

  private TableReservation find(String code) {
    return reservations.findByCode(code)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy mã đặt bàn"));
  }

  /**
   * Một khách đang gọi món tại quán đã chiếm một vị trí thực tế. Không cho khách đó giữ thêm
   * một bàn khác trong cùng lúc — đây là quy tắc nghiệp vụ, nên phải kiểm tra ở server thay vì
   * chỉ ẩn nút ở giao diện.
   */
  // MỚI (chặn đặt bàn trùng): 1 khách hàng chỉ được giữ 1 đặt bàn còn hiệu lực
  // (CONFIRMED/CHECKED_IN/USING) cùng lúc. Trước đây không có chặn này nên khi luồng
  // "Đổi vị trí" (TableReservation.jsx submit()) vì lý do nào đó rơi vào nhánh tạo mới
  // (POST /reservations) thay vì sửa tại chỗ (PATCH /reservations/{code}), server vẫn
  // âm thầm chấp nhận và tạo thêm 1 bản ghi đặt bàn song song với bản ghi cũ thay vì báo
  // lỗi — 2 đặt bàn của cùng 1 khách chiếm 2 bàn khác nhau cùng giờ, khiến cả 2 bàn đó
  // hiện "đã có khách / không phù hợp" trong bộ chọn vị trí dù thực chất là dữ liệu lỗi.
  // Chặn cứng ở đây để lỗi hiện ra ngay lúc thao tác thay vì âm thầm sinh dữ liệu trùng.
  private TableReservation editableOwnedByCustomer(String code, CurrentUser principal) {
    TableReservation r = findOwnedByCustomer(code, principal);
    if (r.status != BookingStatus.CONFIRMED) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Chỉ có thể sửa đặt bàn khi đang ở trạng thái đã xác nhận, chưa check-in");
    }
    return r;
  }

  private TableReservation findOwnedByCustomer(String code, CurrentUser principal) {
    TableReservation r = find(code);
    Long userId = requireSignedIn(principal);
    if (r.customerId == null || !r.customerId.equals(userId)) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem hoặc chỉnh sửa lượt đặt bàn này");
    }
    return r;
  }

  private Long requireSignedIn(CurrentUser principal) {
    if (principal == null || principal.id() == null) {
      throw ApiException.unauthorized("Vui lòng đăng nhập để đặt bàn");
    }
    return principal.id();
  }

  // Luôn khóa hàng của bàn (SELECT ... FOR UPDATE) khi validTableFor được gọi từ trong 1
  // phương thức @Transactional (create/update/switchTable) — xem ghi chú ở đầu các hàm đó.
  private DiningTable validTableFor(Long tableId, int guests) {
    DiningTable table = tables.findByIdForUpdate(tableId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy bàn"));
    // Chỉ chặn ở đây khi nhân viên đã CHỦ ĐỘNG cho bàn ngừng phục vụ (UNAVAILABLE qua PATCH
    // .../status). Các trạng thái "vật lý ngay bây giờ" (OCCUPIED/PAYMENT_PENDING/CLEANING) và
    // việc giữ bàn thủ công (RESERVED) được kiểm tra trong ensureNoConflict() vì cần biết
    // khung giờ khách đang đặt có phủ "hiện tại" hay không mới quyết định đúng được.
    if (table.status == TableStatus.UNAVAILABLE) {
      throw ApiException.conflict("Bàn này hiện không phục vụ");
    }
    if (table.capacity < guests) throw ApiException.conflict("Bàn không đủ chỗ cho số khách này");
    return table;
  }

  private void ensureNoConflict(DiningTable table, LocalDateTime start, LocalDateTime end, Long excludeReservationId) {
    boolean conflict = reservations.findOverlapping(table.id, start.minusMinutes(15), end.plusMinutes(15), ACTIVE).stream()
        .anyMatch(other -> excludeReservationId == null || !other.id.equals(excludeReservationId));
    if (conflict) {
      throw ApiException.conflict("Bàn đã có lượt đặt trong khung giờ này, vui lòng chọn bàn hoặc khung giờ khác");
    }
    // Bàn bị nhân viên giữ thủ công (RESERVED qua PATCH .../status, ví dụ giữ chỗ VIP ngoài
    // luồng đặt online) thì không nhận thêm đặt chỗ ở BẤT KỲ khung giờ nào — đây là quyết định
    // chủ động của quán, khác với OCCUPIED/PAYMENT_PENDING/CLEANING vốn chỉ là trạng thái tạm
    // thời "đang dùng ngay lúc này" và không liên quan tới một khung giờ khác trong tương lai.
    if (table.status == TableStatus.RESERVED) {
      throw ApiException.conflict("Bàn này hiện đang được giữ, vui lòng chọn bàn khác");
    }
    if (coversNow(start, end)) {
      if (hasActiveDineInOrder(table.id)) {
        throw ApiException.conflict("Bàn đang có khách ngồi ngay bây giờ, vui lòng chọn bàn hoặc khung giờ khác");
      }
      if (table.status == TableStatus.OCCUPIED || table.status == TableStatus.PAYMENT_PENDING
          || table.status == TableStatus.CLEANING) {
        throw ApiException.conflict("Bàn đang có khách ngồi ngay bây giờ, vui lòng chọn bàn hoặc khung giờ khác");
      }
    }
  }

  /** Khung giờ khách chọn có phủ thời điểm hiện tại không — chỉ lúc đó mới cần soi CafeOrder
   * đang mở (đơn dine-in không đi qua đặt bàn nên chỉ "hiện tại" mới biết được có khách hay không). */
  private boolean coversNow(LocalDateTime start, LocalDateTime end) {
    LocalDateTime now = policy.now();
    return !start.isAfter(now) && end.isAfter(now);
  }

  private boolean hasActiveDineInOrder(Long tableId) {
    return orders.findFirstByTable_IdAndStatusIn(tableId, ACTIVE_ORDER_STATUSES).isPresent();
  }

  /**
   * MỚI: danh sách bàn đủ chỗ, không UNAVAILABLE, không chồng lấn khung giờ [start, end),
   * sắp theo sức chứa tăng dần (ưu tiên bàn vừa đủ, tránh phí bàn lớn) rồi theo mã bàn.
   * excludeTableId dùng khi tìm bàn THAY THẾ cho 1 bàn đã biết là không còn trống (gia hạn).
   */
  private List<TableCandidate> candidateTables(Long excludeTableId, LocalDateTime start, LocalDateTime end, int guests) {
    Set<Long> busy = reservations.findAllOverlapping(start.minusMinutes(15), end.plusMinutes(15), ACTIVE).stream()
        .map(r -> r.table.id)
        .collect(Collectors.toSet());
    if (coversNow(start, end)) {
      orders.findByStatusIn(ACTIVE_ORDER_STATUSES).stream()
          .filter(o -> o.table != null)
          .forEach(o -> busy.add(o.table.id));
    }
    return tables.findAll().stream()
        .filter(t -> excludeTableId == null || !t.id.equals(excludeTableId))
        // Khung giờ đang tìm phủ "hiện tại": bàn phải AVAILABLE thật (không OCCUPIED/
        // PAYMENT_PENDING/CLEANING/RESERVED/UNAVAILABLE). Khung giờ TƯƠNG LAI: chỉ cần loại
        // RESERVED (nhân viên đang giữ thủ công) và UNAVAILABLE (ngừng phục vụ) — trạng thái
        // "đang dùng ngay lúc này" không có nghĩa gì với một khung giờ khác trong tương lai.
        // Trước đây lọc cứng == AVAILABLE cho MỌI khung giờ, khiến 1 bàn đang có khách vãng
        // lai ngồi bị ẩn khỏi kết quả tìm bàn cho tận... tuần sau, dù lúc đó chắc chắn đã trống.
        .filter(t -> coversNow(start, end)
            ? t.status == TableStatus.AVAILABLE
            : t.status != TableStatus.RESERVED && t.status != TableStatus.UNAVAILABLE)
        .filter(t -> t.capacity >= guests)
        .filter(t -> !busy.contains(t.id))
        .sorted(Comparator.comparingInt((DiningTable t) -> t.capacity).thenComparing(t -> t.code))
        .map(t -> new TableCandidate(t.id, t.code, t.name, t.capacity, t.floor))
        .toList();
  }

  private void validate(Request b) {
    if (b == null || b.name() == null || b.name().isBlank() || b.phone() == null || b.phone().isBlank()
        || b.date() == null || b.time() == null || b.guests() < 1) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng điền đủ thông tin đặt bàn");
    }
    validatePhone(b.phone());
    policy.validate(parseDateTime(b.date(), b.time()), b.durationHours(), b.guests());
  }

  private void validatePhone(String phone) {
    if (phone == null || !phone.trim().matches("^(?:\\+84|0)(?:3|5|7|8|9)\\d{8}$"))
      throw new IllegalArgumentException("Số điện thoại Việt Nam không hợp lệ");
  }

  private void lockCustomer(Long customerId) {
    jdbc.execute("select pg_advisory_xact_lock(" + customerId + ")");
  }

  private void ensureCustomerSchedule(Long customerId, LocalDateTime start, LocalDateTime end, Long excludeId) {
    List<TableReservation> active = reservations.findByCustomerIdAndStatusIn(customerId, ACTIVE).stream()
        .filter(r -> excludeId == null || !r.id.equals(excludeId)).toList();
    if (active.stream().anyMatch(r -> r.startTime.isBefore(end) && r.endTime.isAfter(start)))
      throw ApiException.conflict("Bạn đã có lịch hoặc đang sử dụng bàn trong khung giờ này");
    if (active.stream().filter(r -> r.status == BookingStatus.CONFIRMED && r.endTime.isAfter(policy.now())).count() >= 2)
      throw ApiException.conflict("Bạn đang có 2 lịch sắp tới. Hãy hủy hoặc hoàn tất một lịch trước khi đặt thêm");
  }

  @GetMapping("/mine")
  public List<Response> mine(@AuthenticationPrincipal CurrentUser principal) {
    return reservations.findByCustomerIdAndStatusIn(requireSignedIn(principal), ACTIVE).stream()
        .sorted(Comparator.comparing((TableReservation r) -> r.startTime)).map(this::dto).toList();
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
    return new Response(r.code, r.table.id, r.table.code, r.table.name, r.table.floor, r.customerName, r.phone,
        r.visitDate, r.visitTime, r.durationHours, r.endTime == null ? null : r.endTime.toString(),
        r.guests, r.note, r.status.name(), r.status == BookingStatus.CONFIRMED, r.reminderSent,
        r.arrivalAttentionSent);
  }
}
