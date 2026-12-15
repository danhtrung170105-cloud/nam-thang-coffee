package vn.namthang.catalog.config;

import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Giữ ảnh kéo-thả cùng dữ liệu món mà không bị giới hạn VARCHAR(255) của schema cũ. */
@Component
public class CatalogSchemaMigration {
  private final JdbcTemplate jdbc;

  public CatalogSchemaMigration(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @PostConstruct
  void allowStoredProductImages() {
    jdbc.execute("ALTER TABLE products ALTER COLUMN image_url TYPE TEXT");
  }
}
