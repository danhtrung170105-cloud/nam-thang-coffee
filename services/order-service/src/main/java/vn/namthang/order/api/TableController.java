package vn.namthang.order.api;

import vn.namthang.order.domain.DiningTable;
import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.OrderStatus;
import vn.namthang.order.domain.PaymentStatus;
import vn.namthang.order.domain.PaymentMethod;
import vn.namthang.order.domain.TableStatus;
import vn.namthang.order.repo.DiningTableRepository;
import vn.namthang.order.repo.OrderRepository;
import vn.namthang.order.kafka.OrderEventsProducer;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

/** Tương đương bản gốc (vn.namthang.api.TableController) — path/quyền giữ nguyên. */
@RestController
@RequestMapping("/api/tables")
public class TableController {
  private final DiningTableRepository repo;
  private final OrderRepository orders;
  private final OrderEventsProducer events;

  public TableController(DiningTableRepository repo, OrderRepository orders, OrderEventsProducer events) {
    this.repo = repo;
    this.orders = orders;
    this.events = events;
  }

  // FIX (nhan vien bam "Dat lai ban" nhung the van hien don cu mai): setStatus() ben duoi
  // chi doi field status, khong dong gi toi don - neu ban da o trang thai AVAILABLE san (vd
  // sau 1 lan dat lai truoc do) ma van con don CHUA thanh toan dinh vao ban, PATCH status
  // AVAILABLE -> AVAILABLE la no-op, the bam nut xong khong doi gi ca. release() ben duoi
  // vua dat ban ve trong VUA go don (neu co) khoi ban - don KHONG bi huy/doi trang thai, van
  // giu nguyen de thu ngan tiep tuc theo doi/thanh toan qua trang chi tiet don, chi khong con
  // gan voi ban nay de so do ban khong hien don cu treo mai tren 1 ban da duoc dat lai.
  private static final Set<OrderStatus> ACTIVE_STATUSES =
      EnumSet.of(OrderStatus.CREATED, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.SERVED);

  @PatchMapping("/{id}/release")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public DiningTable release(@PathVariable Long id) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    table.status = TableStatus.AVAILABLE;
    repo.save(table);
    orders.findFirstByTable_IdAndStatusIn(id, ACTIVE_STATUSES).ifPresent(order -> {
      order.table = null;
      orders.save(order);
      events.orderChanged(order);
    });
    events.tableChanged(table);
    return table;
  }

  public record AvailableTable(Long id, String code, String name, int capacity, int floor, TableStatus status) {}
  public record ActiveOrder(boolean active, String orderCode, String paymentMethod) {}

  @GetMapping("/available")
  public List<AvailableTable> available() {
    return repo.findAll().stream()
        .sorted(Comparator.comparing(table -> table.code))
        .map(table -> new AvailableTable(table.id, table.code, table.name, table.capacity, table.floor, table.status))
        .toList();
  }

  @GetMapping("/{code}/active-order")
  public ActiveOrder activeOrder(@PathVariable String code) {
    DiningTable table = repo.findByCode(code)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn " + code));
    // Chỉ bill tiền mặt ở trạng thái CONFIRMED (chưa bắt đầu pha) mới nhận món gọi thêm.
    // Khi barista đã pha, checkout phải hiện như một đơn mới có lựa chọn thanh toán riêng.
    CafeOrder order = orders.findFirstByTable_IdAndPaymentStatusAndPaymentMethodAndStatusInOrderByCreatedAtDesc(
        table.id, PaymentStatus.PENDING, PaymentMethod.CASH, List.of(OrderStatus.CONFIRMED))
        .orElse(null);
    return new ActiveOrder(order != null, order == null ? null : order.code,
        order == null || order.paymentMethod == null ? null : order.paymentMethod.name());
  }

  @GetMapping
  @PreAuthorize("hasAnyRole('BARISTA','CASHIER','MANAGER','OWNER')")
  public List<DiningTable> all() {
    return repo.findAll().stream().sorted(Comparator.comparing(t -> t.code)).toList();
  }

  @GetMapping("/lookup/{codeOrToken}")
  public DiningTable lookup(@PathVariable String codeOrToken) {
    return repo.findByCode(codeOrToken)
        .or(() -> repo.findByQrToken(codeOrToken))
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public DiningTable create(@RequestBody DiningTable body) {
    if (body.capacity < 1) throw new IllegalArgumentException("Sức chứa của bàn phải từ 1 người trở lên");
    if (body.qrToken == null || body.qrToken.isBlank()) {
      body.qrToken = UUID.randomUUID().toString().substring(0, 8);
    }
    body.id = null;
    DiningTable table = repo.save(body);
    events.tableChanged(table);
    return table;
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public DiningTable update(@PathVariable Long id, @RequestBody DiningTable body) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    if (body.name != null) table.name = body.name;
    if (body.capacity < 0) throw new IllegalArgumentException("Sức chứa của bàn không thể là số âm");
    if (body.capacity > 0) table.capacity = body.capacity;
    if (body.status != null) table.status = body.status;
    repo.save(table);
    events.tableChanged(table);
    return table;
  }

  @PatchMapping("/{id}/status")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public DiningTable setStatus(@PathVariable Long id, @RequestParam TableStatus value) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    table.status = value;
    repo.save(table);
    events.tableChanged(table);
    return table;
  }

  @PostMapping("/{id}/depart")
  @PreAuthorize("hasAnyRole('CASHIER','MANAGER','OWNER')")
  public DiningTable depart(@PathVariable Long id) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    if (table.status != TableStatus.OCCUPIED && table.status != TableStatus.PAYMENT_PENDING) {
      throw new IllegalStateException("Bàn không ở trạng thái đang sử dụng");
    }
    if (orders.findFirstByTable_IdAndStatusIn(id, ACTIVE_STATUSES).isPresent()) {
      throw new IllegalStateException("Vui lòng thanh toán và hoàn tất các đơn của bàn trước khi xác nhận khách rời bàn");
    }
    table.status = TableStatus.CLEANING;
    repo.save(table);
    events.tableChanged(table);
    return table;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    repo.deleteById(id);
    events.tableChanged(table);
  }
}
