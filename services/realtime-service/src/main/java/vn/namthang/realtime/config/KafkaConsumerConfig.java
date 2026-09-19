package vn.namthang.realtime.config;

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

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * realtime-service KHÔNG cần biết cấu trúc chi tiết của CafeOrder/DiningTable — chỉ việc
 * nhận nguyên JSON rồi bắn tiếp qua STOMP, nên deserialize thẳng về
 * LinkedHashMap<String,Object> (giữ đúng mọi field, kể cả field lạ) thay vì định nghĩa
 * lại toàn bộ entity — tránh lệch dữ liệu nếu order-service đổi field sau này.
 */
@Configuration
@EnableKafka
@SuppressWarnings("unchecked")
public class KafkaConsumerConfig {

  @Bean
  public ConsumerFactory<String, Map<String, Object>> jsonMapConsumerFactory(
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
    JsonDeserializer<LinkedHashMap> jsonDeserializer = new JsonDeserializer<>(LinkedHashMap.class, mapper, false);
    jsonDeserializer.addTrustedPackages("*");

    return new DefaultKafkaConsumerFactory<>(
        props,
        new ErrorHandlingDeserializer<>(new StringDeserializer()),
        new ErrorHandlingDeserializer<>((JsonDeserializer<Map<String, Object>>) (JsonDeserializer<?>) jsonDeserializer));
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
  public ConcurrentKafkaListenerContainerFactory<String, Map<String, Object>> jsonMapListenerFactory(
      ConsumerFactory<String, Map<String, Object>> jsonMapConsumerFactory) {
    ConcurrentKafkaListenerContainerFactory<String, Map<String, Object>> factory = new ConcurrentKafkaListenerContainerFactory<>();
    factory.setConsumerFactory(jsonMapConsumerFactory);
    return factory;
  }
}
