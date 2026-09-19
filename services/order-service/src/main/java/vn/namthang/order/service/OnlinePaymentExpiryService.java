package vn.namthang.order.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** Hủy các đơn online không được trả tiền, kể cả khi khách đóng hẳn trình duyệt. */
@Service
public class OnlinePaymentExpiryService {
  private final OrderService orders;

  public OnlinePaymentExpiryService(OrderService orders) {
    this.orders = orders;
  }

  @Scheduled(fixedDelay = 60_000)
  public void expireUnpaidOrders() {
    orders.cancelExpiredOnlinePayments();
  }
}
