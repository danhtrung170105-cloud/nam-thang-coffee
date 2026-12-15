package vn.namthang.order.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
  // FIX (don hang loi "Yeu cau dang nhap" khi chon size/topping): getSizes()/getToppings()
  // ben duoi truoc day KHONG log gi va khong bat rieng loi HTTP - neu catalog-service tra
  // 401/403 (vd base URL cau hinh sai), loi bay thang len GlobalExceptionHandler.upstream()
  // va bi relay nguyen van cho khach, du request goc cua khach khong can dang nhap. Log ro
  // URL that + baseUrl dang cau hinh de biet ngay cau hinh nao sai.
  private static final Logger log = LoggerFactory.getLogger(CatalogClient.class);
  private final RestClient client;
  private final String baseUrl;

  public record ProductInfo(Long id, String name, BigDecimal basePrice, boolean available) {}
  public record SizeInfo(Long id, String label, BigDecimal priceDelta, boolean isDefault) {}
  public record ToppingInfo(Long id, String name, BigDecimal price, boolean available) {}
  public record PromotionValidateRequest(String code, BigDecimal subtotal) {}
  public record PromotionValidateResponse(Long promotionId, String code, String description, BigDecimal discount,
      BigDecimal newTotal, String type, BigDecimal value) {}
  public record PromotionPolicy(String type, BigDecimal value) {}

  public PromotionPolicy promotionPolicy(Long id) {
    return client.get().uri("/internal/promotions/{id}", id).retrieve().body(PromotionPolicy.class);
  }

  public CatalogClient(RestClient.Builder builder, @Value("${services.catalog-base-url}") String baseUrl) {
    this.baseUrl = baseUrl;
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
    try {
      log.info("CatalogClient.getSizes({}): goi GET {}/internal/products/{}/sizes (baseUrl cau hinh: {})",
          productId, baseUrl, productId, baseUrl);
      SizeInfo[] arr = client.get().uri("/internal/products/{id}/sizes", productId).retrieve().body(SizeInfo[].class);
      return arr == null ? List.of() : List.of(arr);
    } catch (RestClientResponseException e) {
      log.error("CatalogClient.getSizes({}): loi {} khi goi catalog-service - body: {}",
          productId, e.getStatusCode(), e.getResponseBodyAsString());
      throw e;
    }
  }

  public List<ToppingInfo> getToppings() {
    try {
      log.info("CatalogClient.getToppings(): goi GET {}/internal/toppings (baseUrl cau hinh: {})", baseUrl, baseUrl);
      ToppingInfo[] arr = client.get().uri("/internal/toppings").retrieve().body(ToppingInfo[].class);
      return arr == null ? List.of() : List.of(arr);
    } catch (RestClientResponseException e) {
      log.error("CatalogClient.getToppings(): loi {} khi goi catalog-service - body: {}",
          e.getStatusCode(), e.getResponseBodyAsString());
      throw e;
    }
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
