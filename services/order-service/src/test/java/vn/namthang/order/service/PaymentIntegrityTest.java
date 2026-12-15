package vn.namthang.order.service;

import org.junit.jupiter.api.Test;
import vn.namthang.order.domain.*;
import vn.namthang.order.repo.*;
import vn.namthang.order.kafka.OrderEventsProducer;
import java.math.BigDecimal;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentIntegrityTest {
  @Test void underpaymentAndWrongMethodCannotMarkOrderPaid() {
    var orders = mock(OrderRepository.class);
    var payments = mock(PaymentRepository.class);
    var order = new CafeOrder(); order.code="TEST"; order.total=new BigDecimal("32000"); order.paymentMethod=PaymentMethod.VNPAY;
    when(orders.findByCodeForUpdate("TEST")).thenReturn(Optional.of(order));
    var service = new OrderService(orders, mock(DiningTableRepository.class), payments,
        mock(CatalogClient.class), mock(InventoryClient.class), mock(LoyaltyClient.class), mock(OrderEventsProducer.class));
    assertThrows(IllegalArgumentException.class, () -> service.markPaidByGateway("TEST", PaymentMethod.VNPAY, BigDecimal.ONE));
    assertThrows(IllegalArgumentException.class, () -> service.markPaidByGateway("TEST", PaymentMethod.CASH, order.total));
    assertEquals(PaymentStatus.PENDING, order.paymentStatus);
    verifyNoInteractions(payments);
  }
}
