package vn.namthang.order.repo;

import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.OrderStatus;
import vn.namthang.order.domain.OrderType;
import vn.namthang.order.domain.PaymentMethod;
import vn.namthang.order.domain.PaymentStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.time.Instant;

/**
 * LƯU Ý: file repo/OrderRepository.java gốc bị lỗi giới hạn độ sâu thư mục khi đồng bộ
 * sang môi trường này nên KHÔNG đọc được nguyên văn — nội dung dưới đây suy luận 100% từ
 * cách OrderService/OrderController/DashboardService/PaymentController gọi nó (đã đọc đủ
 * đầy đủ): orders.findAll(), orders.findById(id), orders.save(order),
 * orders.findByCustomerOrderByCreatedAtDesc(user). QUAN TRỌNG: "customer" ở bản gốc là
 * @ManyToOne User -> tên method Spring Data theo relation "customer"; ở đây "customerId"
 * là Long trần nên method tương đương là findByCustomerIdOrderByCreatedAtDesc — ĐÃ ĐỔI
 * TÊN cho khớp field mới, hành vi (lọc theo khách, sắp xếp mới nhất trước) giữ nguyên.
 *
 * TỐI ƯU HIỆU NĂNG: hai method bên dưới (findByCodeIgnoreCase, findFirstByTable_IdAndStatusIn)
 * thay thế cho việc gọi orders.findAll() rồi lọc bằng Java stream ở OrderService/
 * InternalOrderController — findAll() tải TOÀN BỘ bảng đơn hàng (kèm items EAGER-fetch
 * cho từng đơn) vào bộ nhớ mỗi lần chỉ để tìm 1 đơn theo code/bàn, cực kỳ chậm và ngày
 * càng chậm hơn khi số đơn tăng lên — đây là nguyên nhân chính khiến tạo đơn/thanh toán
 * bị chờ lâu. "code" đã có ràng buộc unique (tạo index sẵn ở DB) nên truy vấn theo code
 * gần như tức thời thay vì quét toàn bảng.
 */
public interface OrderRepository extends JpaRepository<CafeOrder, Long> {
  List<CafeOrder> findByCustomerIdOrderByCreatedAtDesc(Long customerId);

  /** Kiểm tra đúng phiên tại bàn mà khách đang thao tác, không lẫn với đơn cũ ở bàn khác. */
  boolean existsByCustomerIdAndOrderTypeAndTable_CodeIgnoreCaseAndStatusIn(Long customerId, OrderType orderType,
      String tableCode, Collection<OrderStatus> statuses);

  Optional<CafeOrder> findByCodeIgnoreCase(String code);

  @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
  @org.springframework.data.jpa.repository.Query("select o from CafeOrder o where lower(o.code) = lower(:code)")
  Optional<CafeOrder> findByCodeForUpdate(@org.springframework.data.repository.query.Param("code") String code);

  Optional<CafeOrder> findFirstByTable_IdAndStatusIn(Long tableId, Collection<OrderStatus> statuses);

  /** Toàn bộ đơn đang "sống" (chưa thanh toán/kết thúc) — dùng để biết bàn nào đang thực sự có khách ngồi ngay bây giờ, không phụ thuộc vào có đặt trước hay không. */
  List<CafeOrder> findByStatusIn(Collection<OrderStatus> statuses);

  Optional<CafeOrder> findFirstByTable_IdAndPaymentStatusAndStatusIn(
      Long tableId, PaymentStatus paymentStatus, Collection<OrderStatus> statuses);

  Optional<CafeOrder> findFirstByTable_IdAndPaymentStatusAndPaymentMethodAndStatusInOrderByCreatedAtDesc(
      Long tableId, PaymentStatus paymentStatus, PaymentMethod paymentMethod, Collection<OrderStatus> statuses);

  Optional<CafeOrder> findFirstByTable_IdAndPaymentStatusAndPaymentMethodInAndStatusIn(
      Long tableId, PaymentStatus paymentStatus, Collection<PaymentMethod> paymentMethods,
      Collection<OrderStatus> statuses);

  List<CafeOrder> findByPaymentStatusAndPaymentMethodInAndStatusAndCreatedAtBefore(
      PaymentStatus paymentStatus, Collection<PaymentMethod> paymentMethods, OrderStatus status, Instant cutoff);
}
