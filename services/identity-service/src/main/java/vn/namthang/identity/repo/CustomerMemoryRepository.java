package vn.namthang.identity.repo;

import vn.namthang.identity.domain.CustomerMemory;
import vn.namthang.identity.domain.CustomerMemoryStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;

/** Giữ nguyên y hệt bản gốc (vn.namthang.repo.CustomerMemoryRepository). */
public interface CustomerMemoryRepository extends JpaRepository<CustomerMemory, Long> {
  List<CustomerMemory> findAllByOrderByCreatedAtDesc();
  List<CustomerMemory> findByStatusOrderByCreatedAtDesc(CustomerMemoryStatus status);
  long countByAuthorIdAndCreatedAtAfter(Long authorId, Instant after);

  // status NULL là dữ liệu cũ tạo trước khi có kiểm duyệt; giữ lại các bài đó như nội dung
  // đã được quán xuất bản, còn mọi bài mới bắt buộc có trạng thái APPROVED mới được hiển thị.
  @Query("select m from CustomerMemory m where m.status is null or m.status = :status order by m.createdAt desc")
  List<CustomerMemory> findPublicByStatus(@Param("status") CustomerMemoryStatus status);
}
