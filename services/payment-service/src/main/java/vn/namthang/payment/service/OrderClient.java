package vn.namthang.payment.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;

/**
 * Gọi REST nội bộ (/internal/orders/**) sang order-service — payment-service không có DB
 * riêng nên mọi đọc/ghi trạng thái đơn đều phải qua đây. Xem InternalOrderController bên
 * order-service.
 */
@Service
public class OrderClient {
  private final RestClient client;

  public record OrderInfo(Long id, String code, BigDecimal total, String status, String customerPhone,
                          String paymentMethod, String paymentStatus) {}
  public record MarkPaidRequest(String method, BigDecimal amount) {}

  public OrderClient(RestClient.Builder builder, @Value("${services.order-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public OrderInfo getOrder(Long id) {
    return client.get().uri("/internal/orders/{id}", id).retrieve().body(OrderInfo.class);
  }

  public OrderInfo getOrderByCode(String code) {
    return client.get().uri("/internal/orders/by-code/{code}", code).retrieve().body(OrderInfo.class);
  }

  public OrderInfo markPaidGateway(String orderCode, String method, BigDecimal amount) {
    return client.post().uri("/internal/orders/by-code/{code}/mark-paid-gateway", orderCode)
        .body(new MarkPaidRequest(method, amount))
        .retrieve().body(OrderInfo.class);
  }

  public void cancelUnpaidGatewayOrder(String orderCode) {
    client.post().uri("/internal/orders/by-code/{code}/cancel-unpaid-gateway", orderCode)
        .retrieve().toBodilessEntity();
  }
}
