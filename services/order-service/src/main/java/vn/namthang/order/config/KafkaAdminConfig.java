package vn.namthang.order.config;

import org.apache.kafka.clients.CommonClientConfigs;
import org.apache.kafka.clients.admin.AdminClientConfig;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.config.SaslConfigs;
import org.apache.kafka.common.config.SslConfigs;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaAdmin;

import java.util.HashMap;
import java.util.Map;

/**
 * Nhiều nhà cung cấp Kafka managed (VD Aiven) mặc định KHÔNG tự tạo topic khi producer
 * gửi message đầu tiên (auto_create_topics_enable=false) — publish sẽ luôn thất bại với
 * UNKNOWN_TOPIC_OR_PARTITION/TimeoutException cho tới khi ai đó tạo topic thủ công trên
 * dashboard. Khai báo topic ở đây để Spring tự tạo (idempotent — bỏ qua nếu đã tồn tại)
 * ngay lúc order-service khởi động, không cần thao tác tay trên broker mỗi khi thêm topic
 * mới. Không set số partition/replication factor cụ thể (TopicBuilder mặc định -1/-1) để
 * broker tự dùng giá trị mặc định của chính nó — tránh lỗi "replication factor không hợp
 * lệ" nếu plan Kafka yêu cầu số replica khác 1.
 */
@Configuration
public class KafkaAdminConfig {

  @Bean
  public KafkaAdmin kafkaAdmin(
      @Value("${spring.kafka.bootstrap-servers}") String bootstrapServers,
      @Value("${kafka.security.protocol:PLAINTEXT}") String securityProtocol,
      @Value("${kafka.security.sasl-mechanism:}") String saslMechanism,
      @Value("${kafka.security.sasl-jaas-config:}") String saslJaasConfig,
      @Value("${kafka.security.ssl-truststore-location:}") String truststoreLocation,
      @Value("${kafka.security.ssl-truststore-certificates:}") String truststoreCertificates,
      @Value("${kafka.security.ssl-truststore-type:PEM}") String truststoreType) {
    Map<String, Object> configs = new HashMap<>();
    configs.put(AdminClientConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
    if (!"PLAINTEXT".equalsIgnoreCase(securityProtocol)) {
      configs.put(CommonClientConfigs.SECURITY_PROTOCOL_CONFIG, securityProtocol);
    }
    if (!saslMechanism.isBlank()) configs.put(SaslConfigs.SASL_MECHANISM, saslMechanism);
    if (!saslJaasConfig.isBlank()) configs.put(SaslConfigs.SASL_JAAS_CONFIG, saslJaasConfig);
    if (!truststoreCertificates.isBlank()) {
      configs.put(SslConfigs.SSL_TRUSTSTORE_CERTIFICATES_CONFIG, truststoreCertificates);
      configs.put(SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG, "PEM");
    } else if (!truststoreLocation.isBlank()) {
      configs.put(SslConfigs.SSL_TRUSTSTORE_LOCATION_CONFIG, truststoreLocation);
      configs.put(SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG, truststoreType);
    }
    // Đừng làm app crash khi khởi động nếu lúc đó broker tạm thời chưa sẵn sàng — tạo
    // topic sẽ được Spring tự thử lại ở lần refresh context kế tiếp / khi cần.
    KafkaAdmin admin = new KafkaAdmin(configs);
    admin.setFatalIfBrokerNotAvailable(false);
    return admin;
  }

  @Bean
  public NewTopic orderEventsTopic(@Value("${kafka.topics.order-events}") String topic) {
    return TopicBuilder.name(topic).build();
  }

  @Bean
  public NewTopic tableEventsTopic(@Value("${kafka.topics.table-events}") String topic) {
    return TopicBuilder.name(topic).build();
  }
}
