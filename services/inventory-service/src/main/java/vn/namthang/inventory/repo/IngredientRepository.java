package vn.namthang.inventory.repo;

import vn.namthang.inventory.domain.Ingredient;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface IngredientRepository extends JpaRepository<Ingredient, Long> {
  /**
   * MỚI (chặn race condition khi trừ kho): SELECT ... FOR UPDATE trên đúng 1 dòng nguyên
   * liệu. InventoryService.ensureAndDeduct()/refund() gọi hàm này (khoá theo thứ tự id
   * tăng dần) thay vì đọc qua @ManyToOne của RecipeItem (không khoá) rồi ghi đè — nếu 2
   * đơn cùng cần 1 nguyên liệu được xử lý gần như đồng thời, giao dịch thứ hai phải đợi
   * giao dịch thứ nhất commit xong rồi mới đọc được tồn mới nhất, tránh lost update
   * (trừ kho sai/kho bị âm).
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from Ingredient i where i.id = :id")
  Optional<Ingredient> lockById(@Param("id") Long id);
}
