package vn.namthang.order.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.repo.OrderRepository;
import vn.namthang.order.security.CurrentUser;
import vn.namthang.order.service.OrderService;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OrderPrivacyTest {
  @Test void anonymousTrackingDoesNotExposeContactDetails() {
    var repository = mock(OrderRepository.class);
    var order = new CafeOrder();
    order.code = "TEST";
    order.customerId = 42L;
    order.customerName = "Private";
    order.customerPhone = "0900000000";
    order.deliveryAddress = "Private address";
    order.note = "Private note";
    var item = new vn.namthang.order.domain.OrderItem();
    item.note = "Private per-item note";
    order.items.add(item);
    when(repository.findByCodeIgnoreCase("TEST")).thenReturn(Optional.of(order));
    // Auto-discovery also loads the Scala module from Kafka's test dependencies;
    // use the Java collection/time mapping used by the web application.
    var controller = new OrderController(mock(OrderService.class), repository,
        new ObjectMapper().registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule()));
    var response = controller.track("TEST", null);
    assertEquals("TEST", response.get("code"));
    var publicItem = (java.util.Map<?, ?>)((java.util.List<?>)response.get("items")).get(0);
    assertFalse(publicItem.containsKey("note"));
    for (var field : new String[]{"customerName", "customerPhone", "deliveryAddress", "note", "customerId", "customer"}) {
      assertFalse(response.containsKey(field), field);
    }
  }
}
