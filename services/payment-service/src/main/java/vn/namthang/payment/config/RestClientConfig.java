package vn.namthang.payment.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.web.client.RestClient;

/** Giống RestClientConfig của order-service — tắt FAIL_ON_UNKNOWN_PROPERTIES vì OrderClient.OrderInfo chỉ khai báo phần field cần dùng. */
@Configuration
public class RestClientConfig {
  @Bean
  public RestClient.Builder restClientBuilder() {
    ObjectMapper mapper = new ObjectMapper()
        .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
        .findAndRegisterModules();
    MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter(mapper);
    return RestClient.builder().messageConverters(list -> {
      list.removeIf(c -> c instanceof MappingJackson2HttpMessageConverter);
      list.add(converter);
    });
  }
}
