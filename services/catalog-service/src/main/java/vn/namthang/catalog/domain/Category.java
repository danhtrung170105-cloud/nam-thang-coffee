package vn.namthang.catalog.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "categories")
public class Category {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(unique = true, nullable = false)
  public String name;

  public int sortOrder = 0;

  public Category() {}

  public Category(String name, int sortOrder) {
    this.name = name;
    this.sortOrder = sortOrder;
  }
}
