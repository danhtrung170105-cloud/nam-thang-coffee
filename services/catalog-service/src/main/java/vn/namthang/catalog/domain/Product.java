package vn.namthang.catalog.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "products")
public class Product {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  public String name;

  @Column(length = 1000)
  public String description;

  public String imageUrl;

  @ManyToOne
  public Category category;

  public BigDecimal basePrice = BigDecimal.ZERO;
  public boolean available = true;

  @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
  public List<ProductSize> sizes = new ArrayList<>();

  public Product() {}

  public Product(String name, Category category, BigDecimal basePrice, String description, String imageUrl) {
    this.name = name;
    this.category = category;
    this.basePrice = basePrice;
    this.description = description;
    this.imageUrl = imageUrl;
  }
}
