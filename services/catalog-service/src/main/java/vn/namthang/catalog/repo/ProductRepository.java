package vn.namthang.catalog.repo;

import vn.namthang.catalog.domain.Product;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProductRepository extends JpaRepository<Product, Long> {
  /**
   * Menu luôn cần cả danh mục và các cỡ món. Fetch cùng lúc để tránh N+1 query
   * (một query sản phẩm rồi thêm query cho từng category/size), vốn rất chậm khi
   * PostgreSQL nằm ở dịch vụ cloud khác.
   */
  @EntityGraph(attributePaths = {"category", "sizes"})
  List<Product> findAllBy();
}
