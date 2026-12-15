package vn.namthang.order.service;

import org.junit.jupiter.api.Test;
import vn.namthang.order.api.TableController;
import vn.namthang.order.domain.*;
import vn.namthang.order.repo.*;
import vn.namthang.order.security.CurrentUser;
import vn.namthang.order.kafka.OrderEventsProducer;
import java.math.BigDecimal;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TablePaymentLifecycleTest {
  final OrderRepository orders = mock(OrderRepository.class);
  final DiningTableRepository tables = mock(DiningTableRepository.class);
  final PaymentRepository payments = mock(PaymentRepository.class);
  final OrderEventsProducer events = mock(OrderEventsProducer.class);
  final OrderService service = new OrderService(orders, tables, payments, mock(CatalogClient.class),
      mock(InventoryClient.class), mock(LoyaltyClient.class), events);
  final CurrentUser cashier = new CurrentUser(7L, "cashier@test.local", "CASHIER");
  CafeOrder order(OrderStatus status) {
    var order = new CafeOrder(); order.id=10L; order.code="TEST-TABLE";
    order.status=status; order.total=new BigDecimal("37000");
    order.table=new DiningTable(); order.table.id=6L; order.table.status=TableStatus.OCCUPIED;
    when(orders.findById(10L)).thenReturn(Optional.of(order));
    when(tables.findById(6L)).thenReturn(Optional.of(order.table));
    return order;
  }
  @Test void paymentBeforePreparationDoesNotAdvanceKitchenOrReleaseTable() {
    var order=order(OrderStatus.CONFIRMED);
    service.pay(10L,"CASH",cashier);
    assertEquals(PaymentStatus.PAID,order.paymentStatus);
    assertEquals(OrderStatus.CONFIRMED,order.status);
    assertEquals(TableStatus.OCCUPIED,order.table.status);
    verify(payments).save(any());
  }
  @Test void finishingPaidBillKeepsGuestsSeatedAndDoesNotChargeAgain() {
    var order=order(OrderStatus.SERVED); order.paymentStatus=PaymentStatus.PAID;
    service.pay(10L,"CASH",cashier);
    assertEquals(OrderStatus.COMPLETED,order.status);
    assertEquals(TableStatus.OCCUPIED,order.table.status);
    verifyNoInteractions(payments);
  }
  @Test void normalPaymentAlsoKeepsGuestsSeated() {
    var order=order(OrderStatus.SERVED);
    service.pay(10L,"CASH",cashier);
    assertEquals(OrderStatus.COMPLETED,order.status);
    assertEquals(PaymentStatus.PAID,order.paymentStatus);
    assertEquals(TableStatus.OCCUPIED,order.table.status);
  }
  @Test void departureIsSeparateAndRequiresAllBillsFinished() {
    var order=order(OrderStatus.SERVED);
    var controller=new TableController(tables,orders,events);
    when(orders.findFirstByTable_IdAndStatusIn(eq(6L),any())).thenReturn(Optional.of(order));
    assertThrows(IllegalStateException.class,()->controller.depart(6L));
    assertEquals(TableStatus.OCCUPIED,order.table.status);
    when(orders.findFirstByTable_IdAndStatusIn(eq(6L),any())).thenReturn(Optional.empty());
    assertEquals(TableStatus.CLEANING,controller.depart(6L).status);
    assertEquals(TableStatus.AVAILABLE,controller.setStatus(6L,TableStatus.AVAILABLE).status);
  }
  @Test void finishedOrCancelledBillsCannotBeCharged() {
    order(OrderStatus.COMPLETED);
    assertThrows(IllegalStateException.class,()->service.pay(10L,"CASH",cashier));
    order(OrderStatus.CANCELLED);
    assertThrows(IllegalStateException.class,()->service.pay(10L,"CASH",cashier));
    verifyNoInteractions(payments);
  }
}
