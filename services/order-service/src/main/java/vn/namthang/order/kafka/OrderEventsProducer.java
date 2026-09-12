package vn.namthang.order.kafka;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
  private static final Logger log = LoggerFactory.getLogger(OrderEventsProducer.class);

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
    send(orderTopic, String.valueOf(order.id), order);
  }

  public void tableChanged(DiningTable table) {
    send(tableTopic, String.valueOf(table.id), table);
  }

  /**
   * Gửi "cố gắng hết sức, không chặn": đồng bộ real-time là tiện ích thêm, KHÔNG được để
   * việc Kafka không tới được (VD môi trường chưa có broker) làm hỏng/treo thao tác chính
   * (tạo đơn, đổi trạng thái) mà khách đang chờ phản hồi. Bắt cả lỗi đồng bộ (send() có thể
   * tự ném ngay nếu hết max.block.ms) lẫn lỗi bất đồng bộ trên Future trả về.
   */
  private void send(String topic, String key, Object payload) {
    try {
      kafka.send(topic, key, payload).exceptionally(ex -> {
        log.warn("Không gửi được sự kiện Kafka tới {}: {}", topic, ex.getMessage());
        return null;
      });
    } catch (Exception ex) {
      log.warn("Không gửi được sự kiện Kafka tới {}: {}", topic, ex.getMessage());
    }
  }
}
