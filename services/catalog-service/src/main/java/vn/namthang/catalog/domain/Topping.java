package vn.namthang.catalog.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "toppings")
public class Topping {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true)
  public String name;

  public BigDecimal price = BigDecimal.ZERO;
  public boolean available = true;

  public Topping() {}

  public Topping(String name, BigDecimal price) {
    this.name = name;
    this.price = price;
  }
}
