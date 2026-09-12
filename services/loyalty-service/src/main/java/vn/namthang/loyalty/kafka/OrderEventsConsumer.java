package vn.namthang.loyalty.kafka;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.namthang.loyalty.service.LoyaltyService;

/**
 * Thay cho việc OrderService (bản gốc) gọi trực tiếp loyaltyService.earnFromOrder() ngay
 * trong transaction chuyển trạng thái COMPLETED — giờ order-service chỉ publish TOÀN BỘ
 * đơn hàng (CafeOrder) lên Kafka mỗi khi có thay đổi, loyalty-service tự lọc ra sự kiện
 * status=COMPLETED và tích điểm KHÔNG đồng bộ (không làm chậm response API chuyển trạng
 * thái đơn bên order-service). Đây là ví dụ rõ nhất cho kiến trúc event-driven trong đồ
 * án — xem ARCHITECTURE.md mục 3.2.
 */
@Component
public class OrderEventsConsumer {
  private static final Logger log = LoggerFactory.getLogger(OrderEventsConsumer.class);
  private final LoyaltyService loyaltyService;

  public OrderEventsConsumer(LoyaltyService loyaltyService) {
    this.loyaltyService = loyaltyService;
  }

  @KafkaListener(topics = "namthang.order-events", containerFactory = "orderEventListenerFactory")
  public void onOrderEvent(OrderEventDto order) {
    if (order == null || !"COMPLETED".equals(order.status())) return;
    if (order.customerId() == null) return; // khách vãng lai không có tài khoản -> không tích điểm, giống bản gốc
    try {
      loyaltyService.earnFromOrder(order.customerId(), order.total(), order.id());
    } catch (Exception e) {
      // Không để 1 sự kiện lỗi làm crash consumer — log để đối chiếu, các đơn khác vẫn xử lý bình thường.
      log.error("Không tích điểm được cho đơn {} (khách {}): {}", order.id(), order.customerId(), e.getMessage());
    }
  }
}
