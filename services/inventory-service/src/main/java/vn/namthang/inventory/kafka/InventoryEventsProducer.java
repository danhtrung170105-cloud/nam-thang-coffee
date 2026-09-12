package vn.namthang.inventory.kafka;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * MỚI: bắn 1 sự kiện nhỏ mỗi khi nguyên liệu/công thức thay đổi (thêm, sửa, xoá, nhập
 * kho), để realtime-service fan-out qua WebSocket ("/topic/inventory") — nhờ vậy trang
 * "Kho nguyên liệu" (Quản lý) và "Nhập kho" (Nhân viên) luôn thấy đúng cùng một số liệu
 * tồn kho mà không cần F5, dù ai vừa sửa ở đâu.
 */
@Component
public class InventoryEventsProducer {
  private static final Logger log = LoggerFactory.getLogger(InventoryEventsProducer.class);

  private final KafkaTemplate<String, Object> kafka;
  private final String topic;

  public InventoryEventsProducer(KafkaTemplate<String, Object> kafka,
      @Value("${kafka.topics.inventory-events}") String topic) {
    this.kafka = kafka;
    this.topic = topic;
  }

  public void changed(String entity, Object id) {
    // Gửi "cố gắng hết sức, không chặn" — xem OrderEventsProducer.send() (order-service) cho
    // lý do đầy đủ: Kafka không tới được KHÔNG được làm hỏng/treo request CRUD đang chờ khách.
    try {
      kafka.send(topic, String.valueOf(id), Map.of("entity", entity, "id", String.valueOf(id)))
          .exceptionally(ex -> {
            log.warn("Không gửi được sự kiện Kafka tới {}: {}", topic, ex.getMessage());
            return null;
          });
    } catch (Exception ex) {
      log.warn("Không gửi được sự kiện Kafka tới {}: {}", topic, ex.getMessage());
    }
  }
}
