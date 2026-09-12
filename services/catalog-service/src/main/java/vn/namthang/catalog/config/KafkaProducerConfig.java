package vn.namthang.catalog.config;

import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.core.ProducerFactory;
import org.springframework.kafka.support.serializer.JsonSerializer;

import java.util.HashMap;
import java.util.Map;

/**
 * MỚI (đồng bộ dữ liệu thực đơn/khuyến mãi giữa các vai trò): giống hệt
 * order-service/config/KafkaProducerConfig.java — khai báo tường minh
 * KafkaTemplate<String,Object>, JsonSerializer không đính type header để bên nhận
 * (realtime-service) deserialize tự do theo Map, không phụ thuộc class Java bên này.
 */
@Configuration
public class KafkaProducerConfig {

  @Bean
  public ProducerFactory<String, Object> producerFactory(
      @Value("${spring.kafka.bootstrap-servers}") String bootstrapServers) {
    Map<String, Object> props = new HashMap<>();
    props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
    props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
    props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, JsonSerializer.class);
    props.put(JsonSerializer.ADD_TYPE_INFO_HEADERS, false);
    // Render (production) hiện CHƯA có Kafka broker nào chạy — bootstrap-servers sẽ
    // trỏ vào localhost:9092 không tồn tại. Mặc định KafkaProducer chờ tới max.block.ms
    // (60s) để lấy metadata trước khi báo lỗi, đủ lâu để chặn hẳn luồng HTTP đang tạo/
    // cập nhật đơn (submit sẽ timeout ở phía khách trước khi biết kết quả). Rút xuống 5s
    // để publish thất bại NHANH thay vì treo — xem thêm cơ chế bắt lỗi ở *EventsProducer.
    props.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 5000);
    return new DefaultKafkaProducerFactory<>(props);
  }

  @Bean
  public KafkaTemplate<String, Object> kafkaTemplate(ProducerFactory<String, Object> producerFactory) {
    return new KafkaTemplate<>(producerFactory);
  }
}
