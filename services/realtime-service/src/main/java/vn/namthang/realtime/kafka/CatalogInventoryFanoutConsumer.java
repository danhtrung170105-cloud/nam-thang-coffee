package vn.namthang.realtime.kafka;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * MỚI: fan-out sự kiện thực đơn/danh mục/topping/khuyến mãi (catalog-service) và kho
 * nguyên liệu/công thức (inventory-service) ra WebSocket — y hệt cách RealtimeFanoutConsumer
 * đang làm cho đơn/bàn (xem file đó), chỉ khác đích STOMP. Dùng chung bean
 * "jsonMapListenerFactory" đã khai báo sẵn ở KafkaConsumerConfig nên KHÔNG cần sửa file đó
 * hay RealtimeFanoutConsumer.java — không đụng gì tới phần đơn/bàn đang chạy tốt.
 */
@Component
public class CatalogInventoryFanoutConsumer {
  private final SimpMessagingTemplate ws;

  public CatalogInventoryFanoutConsumer(SimpMessagingTemplate ws) {
    this.ws = ws;
  }

  @KafkaListener(topics = "namthang.catalog-events", containerFactory = "jsonMapListenerFactory")
  public void onCatalogEvent(Map<String, Object> event) {
    if (event == null) return;
    ws.convertAndSend("/topic/catalog", event);
  }

  @KafkaListener(topics = "namthang.inventory-events", containerFactory = "jsonMapListenerFactory")
  public void onInventoryEvent(Map<String, Object> event) {
    if (event == null) return;
    ws.convertAndSend("/topic/inventory", event);
  }
}
