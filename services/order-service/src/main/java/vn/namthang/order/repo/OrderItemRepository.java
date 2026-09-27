package vn.namthang.order.repo;

import vn.namthang.order.domain.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * Truy vấn phục vụ tính năng gợi ý sản phẩm dựa trên DỮ LIỆU ĐƠN HÀNG THẬT (không gọi AI
 * ngoài, tự tính toán bằng SQL) — đây là phần "market-basket / association rule" của hệ
 * thống gợi ý: 2 sản phẩm càng xuất hiện chung trong nhiều đơn thì càng "hay được mua kèm".
 * Bỏ qua đơn CANCELLED để không tính nhầm sản phẩm khách đã huỷ. Dùng native query vì cần
 * self-join order_items theo order_id — JPQL không diễn đạt gọn kiểu join này.
 */
public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

  interface ProductCount {
    Long getProductId();
    Long getCoCount();
  }

  /** Top sản phẩm hay xuất hiện CHUNG đơn với productId, xếp theo số đơn cùng xuất hiện giảm dần. */
  @Query(value = """
      SELECT oi2.product_id AS productId, COUNT(DISTINCT oi1.order_id) AS coCount
      FROM order_items oi1
      JOIN order_items oi2 ON oi1.order_id = oi2.order_id AND oi2.product_id <> oi1.product_id
      JOIN cafe_orders o ON o.id = oi1.order_id
      WHERE oi1.product_id = :productId AND o.status <> 'CANCELLED'
      GROUP BY oi2.product_id
      ORDER BY coCount DESC
      LIMIT :limit
      """, nativeQuery = true)
  List<ProductCount> findFrequentlyBoughtWith(@Param("productId") Long productId, @Param("limit") int limit);

  /** productId khách đã mua gần đây nhất trước, dùng làm "hồ sơ sở thích" cho gợi ý cá nhân hóa (ai-service). */
  @Query(value = """
      SELECT oi.product_id AS productId
      FROM order_items oi
      JOIN cafe_orders o ON o.id = oi.order_id
      WHERE o.customer_id = :customerId AND o.status <> 'CANCELLED'
      GROUP BY oi.product_id
      ORDER BY MAX(o.created_at) DESC
      LIMIT :limit
      """, nativeQuery = true)
  List<Long> findRecentlyPurchasedProductIds(@Param("customerId") Long customerId, @Param("limit") int limit);

  /** Toàn bộ productId khách từng mua (không giới hạn) — dùng để LOẠI khỏi danh sách gợi ý, tránh gợi ý lại món đã mua. */
  @Query(value = """
      SELECT DISTINCT oi.product_id
      FROM order_items oi
      JOIN cafe_orders o ON o.id = oi.order_id
      WHERE o.customer_id = :customerId AND o.status <> 'CANCELLED'
      """, nativeQuery = true)
  List<Long> findAllPurchasedProductIds(@Param("customerId") Long customerId);
}
