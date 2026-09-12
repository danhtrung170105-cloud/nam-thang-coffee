package vn.namthang.order.kafka;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.DiningTable;

/**
 * Thay thế OrderEventPublisher (bản gốc gọi trực tiếp SimpMessagingTemplate trong cùng
 * process) — order-service giờ CHỈ publish sự kiện lên Kafka, không biết/không quan tâm
 * ai đang lắng nghe (realtime-service fan-out qua WebSocket, loyalty-service tích điểm
 * khi COMPLETED). Publish NGUYÊN object CafeOrder/DiningTable (đúng JSON shape API trả
 * về, nhờ @JsonProperty trên CafeOrder) để bên nhận không cần "làm giàu" lại dữ liệu.
 * Xem ARCHITECTURE.md mục 3.2.
 */
@Component
public class OrderEventsProducer {
  private final KafkaTemplate<String, Object> kafka;
  private final String orderTopic;
  private final String tableTopic;

  public OrderEventsProducer(
      KafkaTemplate<String, Object> kafka,
      @Value("${kafka.topics.order-events}") String orderTopic,
      @Value("${kafka.topics.table-events}") String tableTopic) {
    this.kafka = kafka;
    this.orderTopic = orderTopic;
    this.tableTopic = tableTopic;
  }

  public void orderChanged(CafeOrder order) {
    kafka.send(orderTopic, String.valueOf(order.id), order);
  }

  public void tableChanged(DiningTable table) {
    kafka.send(tableTopic, String.valueOf(table.id), table);
  }
}
