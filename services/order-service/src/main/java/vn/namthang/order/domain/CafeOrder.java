package vn.namthang.order.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Tương đương bản gốc (vn.namthang.domain.CafeOrder), khác 1 điểm QUAN TRỌNG: "customer"
 * và "waiter" không còn là @ManyToOne User (User nay thuộc identity-service, không thể
 * JOIN qua DB khác) — thay bằng customerId/waiterId (Long) trần, CỘNG THÊM 2 getter
 * @JsonProperty bên dưới để JSON trả về vẫn có field lồng nhau "customer"/"waiter" dạng
 * {"id": ...} — bắt buộc phải giữ vì frontend (OrderTracking.jsx) có kiểm tra
 * "order.customer && (...)" để quyết định hiển thị dòng "điểm tích luỹ dự kiến". Đã kiểm
 * tra kỹ toàn bộ frontend: không nơi nào đọc field lồng sâu hơn (vd order.customer.email),
 * nên {"id": ...} là đủ, không cần gọi sang identity-service để "làm giàu" mỗi lần trả
 * đơn (tránh chậm N+1 request).
 */
@Entity
@Table(name = "cafe_orders")
public class CafeOrder {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true)
  public String code;

  /** null với đơn TAKEAWAY/DELIVERY (không gắn bàn). */
  @ManyToOne
  public DiningTable table;

  /** null nếu khách vãng lai chưa đăng nhập. */
  public Long customerId;

  /** Nhân viên đã tạo đơn hộ khách; độc lập với tài khoản khách mua hàng. */
  public Long waiterId;

  @Enumerated(EnumType.STRING)
  public OrderType orderType = OrderType.DINE_IN;

  public String customerName;
  public String customerPhone;
  public String deliveryAddress;

  @Enumerated(EnumType.STRING)
  public OrderStatus status = OrderStatus.CREATED;

  @Enumerated(EnumType.STRING)
  public PaymentStatus paymentStatus = PaymentStatus.PENDING;

  @Enumerated(EnumType.STRING)
  public PaymentMethod paymentMethod;

  /** Khuyến mãi thuộc catalog-service — không JOIN được nữa, chỉ lưu id + snapshot mã/mô tả để hiển thị. */
  public Long promotionId;
  public String promotionCode;
  public String promotionDescription;
  /** Snapshot the rule used at checkout, so additions keep the agreed discount. */
  public String promotionType;
  public BigDecimal promotionValue;

  public BigDecimal subtotal = BigDecimal.ZERO;
  public BigDecimal discount = BigDecimal.ZERO;
  public BigDecimal total = BigDecimal.ZERO;

  public int loyaltyPointsUsed = 0;
  public BigDecimal loyaltyDiscount = BigDecimal.ZERO;

  public String note;
  public Instant createdAt = Instant.now();
  public Instant updatedAt = Instant.now();

  /** MỚI: thời điểm pha chế báo "Hoàn thành" (chuyển sang READY) lần đầu tiên — lưu lại dù
   * đơn tại bàn sau đó tự nhảy thẳng sang SERVED (xem OrderService.transition()) và không còn
   * đứng ở READY để hiện trên bảng pha chế. Dùng để xây lịch sử "đã pha xong hôm nay" — nhân
   * viên xem lại cuối ngày được dù đơn đã sang SERVED/COMPLETED từ lâu. Null nếu đơn chưa từng
   * pha xong (bị huỷ giữa chừng chẳng hạn). ddl-auto=update tự thêm cột này khi deploy. */
  public Instant readyAt;

  @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
  public List<OrderItem> items = new ArrayList<>();

  public record IdRef(Long id) {}

  @JsonProperty("customer")
  public IdRef getCustomerRef() {
    return customerId == null ? null : new IdRef(customerId);
  }

  @JsonProperty("waiter")
  public IdRef getWaiterRef() {
    return waiterId == null ? null : new IdRef(waiterId);
  }

  /** Giữ tên field "promotion" trong JSON như bản gốc (bản gốc trả nguyên object Promotion; ở đây trả bản rút gọn đủ dùng cho FE hiển thị mã/mô tả). */
  public record PromotionRef(Long id, String code, String description) {}

  @JsonProperty("promotion")
  public PromotionRef getPromotionRef() {
    return promotionId == null ? null : new PromotionRef(promotionId, promotionCode, promotionDescription);
  }
}
