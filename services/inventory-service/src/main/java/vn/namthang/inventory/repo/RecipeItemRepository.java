package vn.namthang.inventory.repo;

import vn.namthang.inventory.domain.RecipeItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecipeItemRepository extends JpaRepository<RecipeItem, Long> {
  List<RecipeItem> findByProductId(Long productId);
}
