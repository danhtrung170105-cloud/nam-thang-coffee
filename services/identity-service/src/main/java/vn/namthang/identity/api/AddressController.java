package vn.namthang.identity.api;

import jakarta.validation.Valid;
import vn.namthang.identity.api.dto.AddressDtos.*;
import vn.namthang.identity.domain.Address;
import vn.namthang.identity.exception.ApiException;
import vn.namthang.identity.repo.AddressRepository;
import vn.namthang.identity.security.CurrentUser;
import vn.namthang.identity.service.AddressService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.NoSuchElementException;

/**
 * Sổ địa chỉ giao hàng của CHÍNH khách đang đăng nhập — thêm/sửa/xoá, đặt mặc định, giống
 * "Địa chỉ của tôi" trên Shopee. Nằm dưới /api/auth/** (permitAll ở SecurityConfig) nhưng
 * mỗi hàm tự kiểm tra principal — đúng khuôn mẫu AuthController.me()/refresh() đã dùng, vì
 * JwtAuthFilter vẫn chạy và điền principal cho request có Bearer token hợp lệ dù path là
 * permitAll; ai chưa đăng nhập gọi vào đây đều nhận 401 từ chính controller.
 */
@RestController
@RequestMapping("/api/auth/addresses")
public class AddressController {
  private final AddressRepository addresses;
  private final AddressService addressService;

  public AddressController(AddressRepository addresses, AddressService addressService) {
    this.addresses = addresses;
    this.addressService = addressService;
  }

  @GetMapping
  public List<AddressView> list(@AuthenticationPrincipal CurrentUser principal) {
    Long userId = requireUserId(principal);
    return addresses.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId).stream().map(this::toView).toList();
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AddressView create(@AuthenticationPrincipal CurrentUser principal, @Valid @RequestBody AddressRequest body) {
    Long userId = requireUserId(principal);
    // Sổ không được phép trống mặc định: địa chỉ ĐẦU TIÊN luôn là mặc định dù khách không tick.
    boolean firstAddress = addresses.countByUserId(userId) == 0;
    Address address = new Address();
    address.userId = userId;
    address.label = normalizeLabel(body.label());
    address.recipientName = body.recipientName().trim();
    address.phone = body.phone().trim();
    address.addressLine = body.addressLine().trim();
    address.isDefault = firstAddress || body.isDefault();
    if (address.isDefault) addressService.clearOtherDefaults(userId, null);
    addresses.save(address);
    return toView(address);
  }

  @PatchMapping("/{id}")
  public AddressView update(@AuthenticationPrincipal CurrentUser principal, @PathVariable Long id, @Valid @RequestBody AddressRequest body) {
    Long userId = requireUserId(principal);
    Address address = addresses.findByIdAndUserId(id, userId).orElseThrow(() -> new NoSuchElementException("Không tìm thấy địa chỉ"));
    address.label = normalizeLabel(body.label());
    address.recipientName = body.recipientName().trim();
    address.phone = body.phone().trim();
    address.addressLine = body.addressLine().trim();
    if (body.isDefault() && !address.isDefault) {
      addressService.clearOtherDefaults(userId, id);
      address.isDefault = true;
    }
    // Bỏ tick mặc định ở chính địa chỉ đang mặc định duy nhất thì KHÔNG cho phép — sổ sẽ
    // trống mặc định. Khách muốn đổi mặc định thì đặt mặc định cho địa chỉ khác, không phải
    // bỏ tick ở đây.
    addresses.save(address);
    return toView(address);
  }

  @PatchMapping("/{id}/default")
  public AddressView setDefault(@AuthenticationPrincipal CurrentUser principal, @PathVariable Long id) {
    Long userId = requireUserId(principal);
    Address address = addresses.findByIdAndUserId(id, userId).orElseThrow(() -> new NoSuchElementException("Không tìm thấy địa chỉ"));
    addressService.clearOtherDefaults(userId, id);
    address.isDefault = true;
    addresses.save(address);
    return toView(address);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal CurrentUser principal, @PathVariable Long id) {
    Long userId = requireUserId(principal);
    Address address = addresses.findByIdAndUserId(id, userId).orElseThrow(() -> new NoSuchElementException("Không tìm thấy địa chỉ"));
    boolean wasDefault = address.isDefault;
    addresses.delete(address);
    if (wasDefault) addressService.promoteNextDefault(userId);
  }

  private Long requireUserId(CurrentUser principal) {
    if (principal == null) throw ApiException.unauthorized("Chưa đăng nhập");
    return principal.id();
  }

  private String normalizeLabel(String label) {
    String trimmed = label == null ? "" : label.trim();
    return trimmed.isEmpty() ? null : trimmed;
  }

  private AddressView toView(Address a) {
    return new AddressView(a.id, a.label, a.recipientName, a.phone, a.addressLine, a.isDefault, a.createdAt);
  }
}
