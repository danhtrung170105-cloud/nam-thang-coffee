package vn.namthang.order.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

/** Gọi nội bộ sang catalog-service để lấy giá món/size/topping/khuyến mãi khi tạo đơn — xem ARCHITECTURE.md mục 3.1. */
@Service
public class CatalogClient {
  private final RestClient client;

  public record ProductInfo(Long id, String name, BigDecimal basePrice, boolean available) {}
  public record SizeInfo(Long id, String label, BigDecimal priceDelta, boolean isDefault) {}
  public record ToppingInfo(Long id, String name, BigDecimal price, boolean available) {}
  public record PromotionValidateRequest(String code, BigDecimal subtotal) {}
  public record PromotionValidateResponse(Long promotionId, String code, String description, BigDecimal discount, BigDecimal newTotal) {}

  public CatalogClient(RestClient.Builder builder, @Value("${services.catalog-base-url}") String baseUrl) {
    this.client = builder.baseUrl(baseUrl).build();
  }

  public ProductInfo getProduct(Long id) {
    try {
      return client.get().uri("/internal/products/{id}", id).retrieve().body(ProductInfo.class);
    } catch (RestClientResponseException e) {
      if (e.getStatusCode().value() == 404) {
        throw new NoSuchElementException("Món đã chọn không còn tồn tại");
      }
      throw new IllegalStateException("Catalog hiện không phản hồi. Vui lòng thử lại sau ít phút.");
    } catch (Exception e) {
      throw new IllegalStateException("Không thể kết nối Catalog. Vui lòng thử lại sau ít phút.");
    }
  }

  /**
   * Lấy nhiều sản phẩm trong 1 lần gọi (thay vì gọi getProduct() lặp lại cho từng dòng
   * món khi tạo/sửa đơn) — giảm N round-trip HTTP tuần tự còn 1, xem OrderService.appendItems.
   */
  public Map<Long, ProductInfo> getProducts(List<Long> ids) {
    if (ids.isEmpty()) return Map.of();
    try {
      String joined = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
      ProductInfo[] arr = client.get().uri("/internal/products/batch?ids={ids}", joined)
          .retrieve().body(ProductInfo[].class);
      if (arr == null) return Map.of();
      return Arrays.stream(arr).collect(Collectors.toMap(ProductInfo::id, p -> p, (a, b) -> a));
    } catch (RestClientResponseException e) {
      throw new IllegalStateException("Catalog hiện không phản hồi. Vui lòng thử lại sau ít phút.");
    } catch (Exception e) {
      throw new IllegalStateException("Không thể kết nối Catalog. Vui lòng thử lại sau ít phút.");
    }
  }

  public List<SizeInfo> getSizes(Long productId) {
    SizeInfo[] arr = client.get().uri("/internal/products/{id}/sizes", productId).retrieve().body(SizeInfo[].class);
    return arr == null ? List.of() : List.of(arr);
  }

  public List<ToppingInfo> getToppings() {
    ToppingInfo[] arr = client.get().uri("/internal/toppings").retrieve().body(ToppingInfo[].class);
    return arr == null ? List.of() : List.of(arr);
  }

  /** Ném lỗi trực tiếp từ catalog-service (400/404) nếu mã không hợp lệ/hết hạn/chưa đủ đơn tối thiểu — GlobalExceptionHandler sẽ chuyển tiếp message. */
  public PromotionValidateResponse validatePromotion(String code, BigDecimal subtotal) {
    return client.post().uri("/internal/promotions/validate")
        .body(new PromotionValidateRequest(code, subtotal))
        .retrieve().body(PromotionValidateResponse.class);
  }

  public void markPromotionUsed(Long promotionId) {
    client.post().uri("/internal/promotions/{id}/mark-used", promotionId).retrieve().toBodilessEntity();
  }
}
