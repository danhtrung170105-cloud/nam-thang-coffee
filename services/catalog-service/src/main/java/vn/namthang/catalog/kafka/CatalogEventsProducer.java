package vn.namthang.catalog.kafka;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * MỚI: bắn 1 sự kiện nhỏ mỗi khi món/danh mục/topping/khuyến mãi được tạo/sửa/xoá, để
 * realtime-service fan-out qua WebSocket ("/topic/catalog") — nhờ vậy trang Menu/chi tiết
 * món của khách và các trang Quản lý thực đơn/Khuyến mãi ở phiên khác tự làm mới ngay,
 * không cần bấm F5 mới thấy số liệu mới nhất. Chỉ gửi loại thực thể + id (không gửi
 * nguyên entity) vì bên nhận chỉ cần "tín hiệu để tự gọi lại REST", không cần dữ liệu đầy
 * đủ — tránh phải giữ đồng bộ hình dạng DTO giữa 2 service.
 */
@Component
public class CatalogEventsProducer {
  private final KafkaTemplate<String, Object> kafka;
  private final String topic;

  public CatalogEventsProducer(KafkaTemplate<String, Object> kafka,
      @Value("${kafka.topics.catalog-events}") String topic) {
    this.kafka = kafka;
    this.topic = topic;
  }

  public void changed(String entity, Object id) {
    kafka.send(topic, String.valueOf(id), Map.of("entity", entity, "id", String.valueOf(id)));
  }
}
