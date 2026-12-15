package vn.namthang.order.service;

import org.junit.jupiter.api.Test;
import vn.namthang.order.api.dto.OrderDtos.*;
import vn.namthang.order.domain.*;
import vn.namthang.order.repo.*;
import vn.namthang.order.security.CurrentUser;
import vn.namthang.order.kafka.OrderEventsProducer;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StaffOrderTest {
  private final OrderRepository orders = mock(OrderRepository.class);
  private final DiningTableRepository tables = mock(DiningTableRepository.class);
  private final CatalogClient catalog = mock(CatalogClient.class);
  private final LoyaltyClient loyalty = mock(LoyaltyClient.class);
  private final OrderService service = new OrderService(orders, tables, mock(PaymentRepository.class),
      catalog, mock(InventoryClient.class), loyalty, mock(OrderEventsProducer.class));
  private final CurrentUser cashier = new CurrentUser(7L, "cashier@test.local", "CASHIER");

  private CreateOrderRequest request(String method, int points) {
    return new CreateOrderRequest(OrderType.DINE_IN, "T01", "Khách tại bàn", null, null,
        List.of(new ItemRequest(1L, 2, null, List.of(), "50% đường", "Ít đá", "Tách đá")), null, null, method, points);
  }

  private void prepare() {
    var table = new DiningTable(); table.id=1L; table.code="T01"; table.status=TableStatus.AVAILABLE;
    when(tables.findByCodeForUpdate("T01")).thenReturn(Optional.of(table));
    when(catalog.getProducts(any())).thenReturn(Map.of(1L, new CatalogClient.ProductInfo(1L, "Cà phê", new BigDecimal("30000"), true)));
  }

  @Test void guestOrderBelongsToGuestAndRecordsCreatorOnly() {
    prepare();
    var order = service.createForGuest(request("CASH", 0), cashier);
    assertNull(order.customerId);
    assertEquals(cashier.id(), order.waiterId);
    assertEquals("Khách tại bàn", order.customerName);
    assertEquals(new BigDecimal("60000"), order.total);
    assertEquals("50% đường", order.items.getFirst().sugar);
    assertEquals("Ít đá", order.items.getFirst().ice);
    assertEquals(TableStatus.OCCUPIED, order.table.status);
    verifyNoInteractions(loyalty);
  }

  @Test void regularCustomerCheckoutStillBelongsToBuyer() {
    prepare();
    var order = service.create(request("CASH", 0), cashier);
    assertEquals(cashier.id(), order.customerId);
    assertNull(order.waiterId);
  }

  @Test void cannotSpendStaffPointsOrSubmitOnlinePaymentForGuest() {
    assertThrows(IllegalArgumentException.class, () -> service.createForGuest(request("CASH", 10), cashier));
    assertThrows(IllegalArgumentException.class, () -> service.createForGuest(request("VNPAY", 0), cashier));
    verifyNoInteractions(orders, tables, catalog, loyalty);
  }

  @Test void customersAndAnonymousUsersCannotUseStaffFlow() {
    assertThrows(RuntimeException.class, () -> service.createForGuest(request("CASH", 0), new CurrentUser(3L, "guest@test.local", "CUSTOMER")));
    assertThrows(RuntimeException.class, () -> service.createForGuest(request("CASH", 0), null));
    verifyNoInteractions(orders, tables, catalog, loyalty);
  }
}
