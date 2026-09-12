package vn.namthang.inventory.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "ingredients")
public class Ingredient {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true)
  public String name;

  public String unit;
  public BigDecimal stock = BigDecimal.ZERO;
  public BigDecimal reorderLevel = BigDecimal.ZERO;

  public Ingredient() {}

  public Ingredient(String name, String unit, BigDecimal stock, BigDecimal reorderLevel) {
    this.name = name;
    this.unit = unit;
    this.stock = stock;
    this.reorderLevel = reorderLevel;
  }
}
