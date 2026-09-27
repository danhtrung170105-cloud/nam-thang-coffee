package vn.namthang.order.service;

import vn.namthang.order.repo.OrderItemRepository;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Gợi ý "thường được mua kèm" (frequently bought together) tính trực tiếp từ lịch sử đơn
 * hàng thật trong DB — một dạng association-rule/market-basket đơn giản (đếm đồng xuất
 * hiện trong cùng đơn), khác với phần gợi ý "sản phẩm tương tự" bên ai-service (dựa vào
 * embedding ngữ nghĩa của mô tả món). Hai kiểu gợi ý này bổ sung cho nhau: một dựa vào
 * HÀNH VI mua thật, một dựa vào NỘI DUNG món.
 */
@Service
public class RecommendationService {
  private static final int DEFAULT_LIMIT = 5;

  private final OrderItemRepository orderItems;

  public RecommendationService(OrderItemRepository orderItems) {
    this.orderItems = orderItems;
  }

  public record FrequentlyBoughtItem(Long productId, long orderCount) {}

  public List<FrequentlyBoughtItem> frequentlyBoughtWith(Long productId, int limit) {
    int safeLimit = limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, 20);
    return orderItems.findFrequentlyBoughtWith(productId, safeLimit).stream()
        .map(row -> new FrequentlyBoughtItem(row.getProductId(), row.getCoCount()))
        .toList();
  }

  public List<Long> recentlyPurchasedProductIds(Long customerId, int limit) {
    int safeLimit = limit <= 0 ? 10 : Math.min(limit, 50);
    return orderItems.findRecentlyPurchasedProductIds(customerId, safeLimit);
  }

  public List<Long> allPurchasedProductIds(Long customerId) {
    return orderItems.findAllPurchasedProductIds(customerId);
  }
}
