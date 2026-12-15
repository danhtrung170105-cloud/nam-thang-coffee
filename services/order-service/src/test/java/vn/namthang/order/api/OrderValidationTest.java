package vn.namthang.order.api;

import org.junit.jupiter.api.Test;
import jakarta.validation.Validation;
import vn.namthang.order.api.dto.OrderDtos.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class OrderValidationTest {
  @Test void everyOrderEntryPointRejectsNonPositiveQuantities() {
    try (var factory = Validation.buildDefaultValidatorFactory()) {
      var validator = factory.getValidator();
      for (int qty : new int[]{0, -1}) {
        var items = List.of(new ItemRequest(1L, qty, null, null, null, null, null));
        for (Object body : new Object[]{new CreateOrderRequest(null, null, null, null, null, items, null, null, null, null),
            new AddItemsRequest(items), new UpdateOrderItemsRequest(items), new AddItemsToTableRequest("T01", items)}) {
          assertTrue(validator.validate(body).stream().anyMatch(v -> v.getPropertyPath().toString().contains("quantity")));
        }
      }
      assertFalse(validator.validate(new AddItemsRequest(Arrays.asList((ItemRequest)null))).isEmpty());
    }
  }
}
