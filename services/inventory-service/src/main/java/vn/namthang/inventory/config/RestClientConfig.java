package vn.namthang.inventory.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.web.client.RestClient;

/**
 * TỐI ƯU HIỆU NĂNG: trước đây RestClient không đặt timeout nào — khi service nội bộ kia
 * chậm hoặc đang "ngủ" (Render free tier tự tắt service sau ~15 phút không có request và
 * cần vài chục giây để khởi động lại), lời gọi có thể treo gần như vô hạn (JDK mặc định
 * không có read-timeout), khiến 1 request của người dùng (đăng nhập/đặt hàng/thanh toán)
 * bị "chờ load" rất lâu thay vì báo lỗi rõ ràng để thử lại. Đặt timeout hữu hạn (connect
 * 5s, read 15s) giúp lỗi nhanh, không giữ thread/connection lâu, và không kéo theo các
 * request khác bị chậm dây chuyền.
 */
@Configuration
public class RestClientConfig {
  @Bean
  public RestClient.Builder restClientBuilder() {
    ObjectMapper mapper = new ObjectMapper()
        .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
        .findAndRegisterModules();
    MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter(mapper);

    SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(5000);
    requestFactory.setReadTimeout(15000);

    return RestClient.builder()
        .requestFactory(requestFactory)
        .messageConverters(list -> {
          list.removeIf(c -> c instanceof MappingJackson2HttpMessageConverter);
          list.add(converter);
        });
  }
}
