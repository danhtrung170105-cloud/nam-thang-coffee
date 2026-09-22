package vn.namthang.identity.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public class AddressDtos {
  public record AddressRequest(
      @Size(max = 40, message = "Nhãn tối đa 40 ký tự") String label,
      @NotBlank @Size(min = 2, max = 80, message = "Tên người nhận cần 2-80 ký tự") String recipientName,
      @NotBlank @Pattern(regexp = "^(?:\\+84|0)(?:3|5|7|8|9)\\d{8}$", message = "Số điện thoại Việt Nam không hợp lệ") String phone,
      @NotBlank @Size(max = 500, message = "Địa chỉ tối đa 500 ký tự") String addressLine,
      boolean isDefault) {}

  public record AddressView(
      Long id,
      String label,
      String recipientName,
      String phone,
      String addressLine,
      boolean isDefault,
      Instant createdAt) {}
}
