package vn.namthang.identity.domain;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Sổ địa chỉ giao hàng của khách — kiểu Shopee: một khách có thể lưu nhiều địa chỉ (nhà,
 * công ty...), thêm/sửa/xoá tự do, và đúng một địa chỉ được đánh dấu mặc định tại một thời
 * điểm để Thanh toán tự điền (xem AddressService, AddressController).
 */
@Entity
@Table(name = "user_addresses")
public class Address {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @Column(nullable = false)
  public Long userId;

  /** Nhãn tự đặt kiểu "Nhà", "Công ty" — tuỳ chọn, khách để trống cũng được. */
  public String label;

  @Column(nullable = false)
  public String recipientName;

  @Column(nullable = false)
  public String phone;

  @Column(nullable = false, length = 500)
  public String addressLine;

  public boolean isDefault = false;
  public Instant createdAt = Instant.now();

  public Address() {}
}
