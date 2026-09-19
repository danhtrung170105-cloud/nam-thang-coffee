package vn.namthang.order.config;

import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.clients.CommonClientConfigs;
import org.apache.kafka.common.config.SaslConfigs;
import org.apache.kafka.common.config.SslConfigs;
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
 * Khai báo tường minh KafkaTemplate<String,Object> (thay vì trông cậy hoàn toàn vào
 * autoconfiguration của Spring Boot) để chắc chắn kiểu generic khớp với nơi inject
 * (OrderEventsProducer) và JsonSerializer không đính kèm type header (add.type.headers=
 * false) — bên nhận (realtime-service/loyalty-service) deserialize theo type của riêng
 * họ, không phụ thuộc tên class Java phía order-service.
 */
@Configuration
public class KafkaProducerConfig {

  @Bean
  public ProducerFactory<String, Object> producerFactory(
      @Value("${spring.kafka.bootstrap-servers}") String bootstrapServers,
      @Value("${kafka.security.protocol:PLAINTEXT}") String securityProtocol,
      @Value("${kafka.security.sasl-mechanism:}") String saslMechanism,
      @Value("${kafka.security.sasl-jaas-config:}") String saslJaasConfig,
      @Value("${kafka.security.ssl-truststore-location:}") String truststoreLocation,
      @Value("${kafka.security.ssl-truststore-certificates:}") String truststoreCertificates,
      @Value("${kafka.security.ssl-truststore-type:PEM}") String truststoreType) {
    Map<String, Object> props = new HashMap<>();
    props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
    props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
    props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, JsonSerializer.class);
    props.put(JsonSerializer.ADD_TYPE_INFO_HEADERS, false);
    addAivenSecurity(props, securityProtocol, saslMechanism, saslJaasConfig, truststoreLocation, truststoreCertificates, truststoreType);
    // Render (production) hiện CHƯA có Kafka broker nào chạy — bootstrap-servers sẽ
    // trỏ vào localhost:9092 không tồn tại. Mặc định KafkaProducer chờ tới max.block.ms
    // (60s) để lấy metadata trước khi báo lỗi, đủ lâu để chặn hẳn luồng HTTP đang tạo/
    // cập nhật đơn (submit sẽ timeout ở phía khách trước khi biết kết quả). Rút xuống 5s
    // để publish thất bại NHANH thay vì treo — xem thêm cơ chế bắt lỗi ở *EventsProducer.
    props.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 5000);
    return new DefaultKafkaProducerFactory<>(props);
  }

  private static void addAivenSecurity(Map<String, Object> props, String protocol, String mechanism,
      String jaasConfig, String truststoreLocation, String truststoreCertificates, String truststoreType) {
    if (!"PLAINTEXT".equalsIgnoreCase(protocol)) {
      props.put(CommonClientConfigs.SECURITY_PROTOCOL_CONFIG, protocol);
    }
    if (!mechanism.isBlank()) props.put(SaslConfigs.SASL_MECHANISM, mechanism);
    if (!jaasConfig.isBlank()) props.put(SaslConfigs.SASL_JAAS_CONFIG, jaasConfig);
    if (!truststoreCertificates.isBlank()) {
      props.put(SslConfigs.SSL_TRUSTSTORE_CERTIFICATES_CONFIG, truststoreCertificates);
      props.put(SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG, "PEM");
    } else if (!truststoreLocation.isBlank()) {
      props.put(SslConfigs.SSL_TRUSTSTORE_LOCATION_CONFIG, truststoreLocation);
      props.put(SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG, truststoreType);
    }
  }

  @Bean
  public KafkaTemplate<String, Object> kafkaTemplate(ProducerFactory<String, Object> producerFactory) {
    return new KafkaTemplate<>(producerFactory);
  }
}
