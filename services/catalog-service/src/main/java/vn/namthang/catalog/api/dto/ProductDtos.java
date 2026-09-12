package vn.namthang.catalog.api.dto;

import java.math.BigDecimal;
import java.util.List;

public class ProductDtos {
  public record SizeRequest(String label, BigDecimal priceDelta, boolean isDefault) {}

  public record ProductRequest(
      String name,
      String description,
      String imageUrl,
      BigDecimal basePrice,
      boolean available,
      Long categoryId,
      List<SizeRequest> sizes) {}
}
