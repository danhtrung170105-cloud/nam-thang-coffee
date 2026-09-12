package vn.namthang.catalog.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "product_sizes")
public class ProductSize {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @ManyToOne
  @JsonIgnore
  public Product product;

  public String label;
  public BigDecimal priceDelta = BigDecimal.ZERO;
  public boolean isDefault = false;

  public ProductSize() {}

  public ProductSize(Product product, String label, BigDecimal priceDelta, boolean isDefault) {
    this.product = product;
    this.label = label;
    this.priceDelta = priceDelta;
    this.isDefault = isDefault;
  }
}
