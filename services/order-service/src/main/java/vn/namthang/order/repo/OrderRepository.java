package vn.namthang.order.repo;

import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.OrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * LƯU Ý: file repo/OrderRepository.java gốc bị lỗi giới hạn độ sâu thư mục khi đồng bộ
 * sang môi trường này nên KHÔNG đọc được nguyên văn — nội dung dưới đây suy luận 100% từ
 * cách OrderService/OrderController/DashboardService/PaymentController gọi nó (đã đọc đủ
 * đầy đủ): orders.findAll(), orders.findById(id), orders.save(order),
 * orders.findByCustomerOrderByCreatedAtDesc(user). QUAN TRỌNG: "customer" ở bản gốc là
 * @ManyToOne User -> tên method Spring Data theo relation "customer"; ở đây "customerId"
 * là Long trần nên method tương đương là findByCustomerIdOrderByCreatedAtDesc — ĐÃ ĐỔI
 * TÊN cho khớp field mới, hành vi (lọc theo khách, sắp xếp mới nhất trước) giữ nguyên.
 */
public interface OrderRepository extends JpaRepository<CafeOrder, Long> {
  List<CafeOrder> findByCustomerIdOrderByCreatedAtDesc(Long customerId);

  Optional<CafeOrder> findByCodeIgnoreCase(String code);

  Optional<CafeOrder> findFirstByTable_IdAndStatusIn(Long tableId, Collection<OrderStatus> statuses);
}
