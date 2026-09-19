package vn.namthang.order.repo;

import vn.namthang.order.domain.DiningTable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.util.Optional;

public interface DiningTableRepository extends JpaRepository<DiningTable, Long> {
  Optional<DiningTable> findByCode(String code);
  Optional<DiningTable> findByQrToken(String qrToken);

  /**
   * FIX (race điều kiện đặt/chọn bàn): khóa hàng (SELECT ... FOR UPDATE) trong suốt transaction
   * gọi hàm này, để 2 yêu cầu tạo đơn tại quán / đặt bàn cùng lúc cho CÙNG 1 bàn không thể cùng
   * đọc "bàn còn trống" trước khi cả hai commit — request thứ hai phải đợi request thứ nhất
   * commit xong rồi mới đọc lại và phát hiện đúng xung đột. Chỉ dùng ở nơi có kiểm tra-rồi-ghi
   * (check-then-write) cần tính nguyên tử, không dùng cho các lượt đọc bình thường.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from DiningTable t where t.code = :code")
  Optional<DiningTable> findByCodeForUpdate(@Param("code") String code);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from DiningTable t where t.id = :id")
  Optional<DiningTable> findByIdForUpdate(@Param("id") Long id);
}
