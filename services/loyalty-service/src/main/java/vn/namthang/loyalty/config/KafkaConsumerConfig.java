package vn.namthang.loyalty.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.CommonClientConfigs;
import org.apache.kafka.common.config.SaslConfigs;
import org.apache.kafka.common.config.SslConfigs;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.annotation.EnableKafka;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.kafka.core.DefaultKafkaConsumerFactory;
import org.springframework.kafka.support.serializer.ErrorHandlingDeserializer;
import org.springframework.kafka.support.serializer.JsonDeserializer;
import vn.namthang.loyalty.kafka.OrderEventDto;

import java.util.HashMap;
import java.util.Map;

/**
 * Deserialize JSON theo TARGET TYPE tường minh (OrderEventDto), KHÔNG dựa vào type
 * header của producer — vì order-service publish nguyên object CafeOrder (nhiều field
 * hơn OrderEventDto rất nhiều), loyalty-service chỉ đọc phần mình cần. ObjectMapper bật
 * FAIL_ON_UNKNOWN_PROPERTIES=false để bỏ qua an toàn các field lạ (items, table, v.v.).
 * Bọc thêm ErrorHandlingDeserializer để 1 message lỗi format không làm treo cả consumer.
 */
@Configuration
@EnableKafka
public class KafkaConsumerConfig {

  @Bean
  public ConsumerFactory<String, OrderEventDto> orderEventConsumerFactory(
      @Value("${spring.kafka.bootstrap-servers}") String bootstrapServers,
      @Value("${spring.kafka.consumer.group-id}") String groupId,
      @Value("${kafka.security.protocol:PLAINTEXT}") String securityProtocol,
      @Value("${kafka.security.sasl-mechanism:}") String saslMechanism,
      @Value("${kafka.security.sasl-jaas-config:}") String saslJaasConfig,
      @Value("${kafka.security.ssl-truststore-location:}") String truststoreLocation,
      @Value("${kafka.security.ssl-truststore-certificates:}") String truststoreCertificates,
      @Value("${kafka.security.ssl-truststore-type:PEM}") String truststoreType) {
    Map<String, Object> props = new HashMap<>();
    props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
    props.put(ConsumerConfig.GROUP_ID_CONFIG, groupId);
    props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
    addAivenSecurity(props, securityProtocol, saslMechanism, saslJaasConfig, truststoreLocation, truststoreCertificates, truststoreType);

    ObjectMapper mapper = new ObjectMapper()
        .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
        .findAndRegisterModules();
    JsonDeserializer<OrderEventDto> jsonDeserializer = new JsonDeserializer<>(OrderEventDto.class, mapper, false);
    jsonDeserializer.setRemoveTypeHeaders(false);
    jsonDeserializer.addTrustedPackages("*");

    return new DefaultKafkaConsumerFactory<>(
        props,
        new ErrorHandlingDeserializer<>(new StringDeserializer()),
        new ErrorHandlingDeserializer<>(jsonDeserializer));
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
  public ConcurrentKafkaListenerContainerFactory<String, OrderEventDto> orderEventListenerFactory(
      ConsumerFactory<String, OrderEventDto> orderEventConsumerFactory) {
    ConcurrentKafkaListenerContainerFactory<String, OrderEventDto> factory = new ConcurrentKafkaListenerContainerFactory<>();
    factory.setConsumerFactory(orderEventConsumerFactory);
    return factory;
  }
}
