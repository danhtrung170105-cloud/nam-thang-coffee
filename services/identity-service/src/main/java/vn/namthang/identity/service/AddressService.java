package vn.namthang.identity.service;

import org.springframework.stereotype.Service;
import vn.namthang.identity.domain.Address;
import vn.namthang.identity.repo.AddressRepository;

import java.util.Optional;

/**
 * Quy tắc dùng chung cho sổ địa chỉ — cả AuthController (tạo địa chỉ đầu tiên lúc đăng ký,
 * đọc địa chỉ mặc định để trả trong AuthResponse) lẫn AddressController (CRUD sổ địa chỉ ở
 * trang "Thông tin & cài đặt") đều gọi vào đây, để chỗ nào cũng tuân theo đúng một quy tắc:
 * tại một thời điểm, một khách chỉ có ĐÚNG một địa chỉ mặc định.
 */
@Service
public class AddressService {
  private final AddressRepository addresses;

  public AddressService(AddressRepository addresses) {
    this.addresses = addresses;
  }

  /** Tạo địa chỉ đầu tiên (đánh dấu mặc định) lúc khách đăng ký, nếu họ có nhập/định vị. */
  public void createInitial(Long userId, String addressLine, String recipientName, String phone) {
    if (addressLine == null || addressLine.isBlank()) return;
    Address address = new Address();
    address.userId = userId;
    address.label = "Địa chỉ mặc định";
    address.recipientName = recipientName;
    address.phone = phone;
    address.addressLine = addressLine.trim();
    address.isDefault = true;
    addresses.save(address);
  }

  public Optional<String> defaultAddressLineOf(Long userId) {
    return addresses.findByUserIdAndIsDefaultTrue(userId).map(a -> a.addressLine);
  }

  /** Bỏ cờ mặc định ở mọi địa chỉ khác của khách này (trừ exceptId, nếu có). */
  public void clearOtherDefaults(Long userId, Long exceptId) {
    addresses.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId).forEach(a -> {
      if (a.isDefault && !a.id.equals(exceptId)) {
        a.isDefault = false;
        addresses.save(a);
      }
    });
  }

  /** Sau khi xoá đúng địa chỉ đang mặc định, tự chuyển mặc định sang địa chỉ mới nhất còn lại. */
  public void promoteNextDefault(Long userId) {
    addresses.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId).stream().findFirst().ifPresent(next -> {
      if (!next.isDefault) {
        next.isDefault = true;
        addresses.save(next);
      }
    });
  }
}
