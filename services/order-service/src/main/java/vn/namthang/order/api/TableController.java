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
import java.util.List;
import java.util.NoSuchElementException;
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
  @PreAuthorize("hasAnyRole('STAFF','BARISTA','CASHIER','MANAGER','OWNER')")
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
    if (body.qrToken == null || body.qrToken.isBlank()) {
      body.qrToken = UUID.randomUUID().toString().substring(0, 8);
    }
    body.id = null;
    return repo.save(body);
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasAnyRole('STAFF','MANAGER','OWNER')")
  public DiningTable update(@PathVariable Long id, @RequestBody DiningTable body) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    if (body.name != null) table.name = body.name;
    if (body.capacity > 0) table.capacity = body.capacity;
    if (body.status != null) table.status = body.status;
    repo.save(table);
    events.tableChanged(table);
    return table;
  }

  @PatchMapping("/{id}/status")
  @PreAuthorize("hasAnyRole('STAFF','CASHIER','MANAGER','OWNER')")
  public DiningTable setStatus(@PathVariable Long id, @RequestParam TableStatus value) {
    DiningTable table = repo.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn"));
    table.status = value;
    repo.save(table);
    events.tableChanged(table);
    return table;
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public void delete(@PathVariable Long id) {
    repo.deleteById(id);
  }
}
