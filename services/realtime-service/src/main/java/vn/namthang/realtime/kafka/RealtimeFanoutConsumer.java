package vn.namthang.realtime.kafka;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Thay thế OrderEventPublisher (bản gốc gọi trực tiếp trong process) — nhận sự kiện từ
 * Kafka rồi bắn tiếp qua STOMP, GIỮ NGUYÊN đúng 3 topic/đích cũ để frontend (lib/ws.js,
 * không đổi gì) hoạt động y hệt:
 *   - orderChanged(order) bản gốc gửi tới CẢ "/topic/orders" VÀ "/topic/kitchen"
 *   - tableChanged(table) bản gốc gửi tới "/topic/tables"
 * order-service publish NGUYÊN object CafeOrder/DiningTable lên Kafka (không bọc thêm
 * lớp nào) nên ở đây chỉ việc forward nguyên payload — xem ARCHITECTURE.md mục 3.2.
 */
@Component
public class RealtimeFanoutConsumer {
  private final SimpMessagingTemplate ws;

  public RealtimeFanoutConsumer(SimpMessagingTemplate ws) {
    this.ws = ws;
  }

  @KafkaListener(topics = "namthang.order-events", containerFactory = "jsonMapListenerFactory")
  public void onOrderEvent(Map<String, Object> order) {
    if (order == null) return;
    // Kênh STOMP công khai chỉ phát tín hiệu, không phát thông tin đơn hoặc khách hàng.
    Map<String, Object> signal = Map.of("changed", true);
    ws.convertAndSend("/topic/orders", signal);
    ws.convertAndSend("/topic/kitchen", signal);
  }

  @KafkaListener(topics = "namthang.table-events", containerFactory = "jsonMapListenerFactory")
  public void onTableEvent(Map<String, Object> table) {
    if (table == null) return;
    ws.convertAndSend("/topic/tables", Map.of("changed", true));
  }
}
