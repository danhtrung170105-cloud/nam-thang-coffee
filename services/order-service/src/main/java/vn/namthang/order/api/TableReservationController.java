package vn.namthang.order.api;

import vn.namthang.order.domain.*;
import vn.namthang.order.exception.ApiException;
import vn.namthang.order.repo.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.time.*;
import java.util.UUID;

/** Giữ nguyên y hệt bản gốc (vn.namthang.api.TableReservationController). */
@RestController @RequestMapping("/api/reservations")
public class TableReservationController {
  private final TableReservationRepository reservations; private final DiningTableRepository tables;
  public TableReservationController(TableReservationRepository reservations, DiningTableRepository tables) { this.reservations = reservations; this.tables = tables; }
  public record Request(Long tableId, String name, String phone, String date, String time, int guests, String note) {}
  public record Response(String code, Long tableId, String tableName, int floor, String name, String phone, String date, String time, int guests, String note, Instant createdAt, Instant editableUntil, boolean cancelled, boolean canModify) {}
  private Response dto(TableReservation r) { Instant until = r.createdAt.plus(Duration.ofMinutes(15)); return new Response(r.code, r.table.id, r.table.name, r.table.floor, r.customerName, r.phone, r.visitDate, r.visitTime, r.guests, r.note, r.createdAt, until, r.cancelled, !r.cancelled && Instant.now().isBefore(until)); }
  @PostMapping public Response create(@RequestBody Request body) { DiningTable table = validTable(body.tableId()); TableReservation r = new TableReservation(); r.code = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(); r.table = table; apply(r, body); table.status = TableStatus.RESERVED; tables.save(table); return dto(reservations.save(r)); }
  @GetMapping("/{code}") public Response one(@PathVariable String code) { return dto(find(code)); }
  @PatchMapping("/{code}") public Response update(@PathVariable String code, @RequestBody Request body) { TableReservation r = editable(code); DiningTable next = tables.findById(body.tableId()).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy bàn")); if (!r.table.id.equals(next.id)) { if (next.status != TableStatus.AVAILABLE) throw ApiException.conflict("Bàn này vừa được giữ, vui lòng chọn bàn khác"); r.table.status = TableStatus.AVAILABLE; tables.save(r.table); next.status = TableStatus.RESERVED; tables.save(next); r.table = next; } apply(r, body); r.updatedAt = Instant.now(); return dto(reservations.save(r)); }
  @DeleteMapping("/{code}") public Response cancel(@PathVariable String code) { TableReservation r = editable(code); r.cancelled = true; r.updatedAt = Instant.now(); r.table.status = TableStatus.AVAILABLE; tables.save(r.table); return dto(reservations.save(r)); }
  private TableReservation find(String code) { return reservations.findByCode(code).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy mã đặt bàn")); }
  private TableReservation editable(String code) { TableReservation r = find(code); if (r.cancelled) throw new ApiException(HttpStatus.CONFLICT, "Đặt bàn này đã được hủy"); if (!Instant.now().isBefore(r.createdAt.plus(Duration.ofMinutes(15)))) throw new ApiException(HttpStatus.FORBIDDEN, "Chỉ có thể sửa hoặc hủy trong 15 phút đầu sau khi đặt"); return r; }
  private DiningTable validTable(Long id) { DiningTable table = tables.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy bàn")); if (table.status != TableStatus.AVAILABLE) throw ApiException.conflict("Bàn này vừa được giữ, vui lòng chọn bàn khác"); return table; }
  private void apply(TableReservation r, Request b) { if (b == null || b.name() == null || b.name().isBlank() || b.phone() == null || b.phone().isBlank() || b.date() == null || b.time() == null || b.guests() < 1) throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng điền đủ thông tin đặt bàn"); r.customerName = b.name().trim(); r.phone = b.phone().trim(); r.visitDate = b.date(); r.visitTime = b.time(); r.guests = b.guests(); r.note = b.note() == null ? null : b.note().trim(); }
}
