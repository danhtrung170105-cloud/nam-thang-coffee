package vn.namthang.order.api;

import org.junit.jupiter.api.Test;
import vn.namthang.order.domain.DiningTable;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.DiningTableRepository;
import vn.namthang.order.repo.OrderRepository;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class TableEventsTest {
  private final DiningTableRepository tables = mock(DiningTableRepository.class);
  private final OrderEventsProducer events = mock(OrderEventsProducer.class);
  private final TableController controller = new TableController(tables, mock(OrderRepository.class), events);

  @Test
  void creatingTableNotifiesOtherScreensAfterSaving() {
    DiningTable request = new DiningTable();
    request.capacity = 2;
    DiningTable saved = new DiningTable();
    saved.id = 42L;
    when(tables.save(any(DiningTable.class))).thenReturn(saved);
    assertSame(saved, controller.create(request));
    var sequence = inOrder(tables, events);
    sequence.verify(tables).save(request);
    sequence.verify(events).tableChanged(saved);
  }

  @Test
  void deletingTableNotifiesOtherScreensAfterDeletion() {
    DiningTable table = new DiningTable();
    table.id = 42L;
    when(tables.findById(42L)).thenReturn(Optional.of(table));
    controller.delete(42L);
    var sequence = inOrder(tables, events);
    sequence.verify(tables).deleteById(42L);
    sequence.verify(events).tableChanged(table);
  }
}
