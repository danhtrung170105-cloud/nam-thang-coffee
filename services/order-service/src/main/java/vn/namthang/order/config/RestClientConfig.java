package vn.namthang.order.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.web.client.RestClient;

/**
 * RestClient dùng để gọi REST nội bộ sang các service khác (catalog/inventory/loyalty/
 * identity). ObjectMapper tắt FAIL_ON_UNKNOWN_PROPERTIES vì các DTO "Info"/"Summary" ở
 * đây chỉ khai báo phần field order-service thật sự cần — service kia trả về nhiều field
 * hơn (vd Product có thêm description/imageUrl/sizes) và phải bỏ qua an toàn.
 */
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
