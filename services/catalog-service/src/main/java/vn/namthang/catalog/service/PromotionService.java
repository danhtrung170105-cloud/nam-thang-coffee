package vn.namthang.catalog.service;

import vn.namthang.catalog.domain.Promotion;
import vn.namthang.catalog.domain.PromotionType;
import vn.namthang.catalog.repo.PromotionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.NoSuchElementException;

/**
 * LƯU Ý QUAN TRỌNG: file service/PromotionService.java gốc bị lỗi giới hạn độ sâu thư
 * mục khi đồng bộ (device_stage_files) sang môi trường này nên KHÔNG đọc được nguyên
 * văn — toàn bộ logic dưới đây được suy luận lại 100% từ cách OrderService/
 * PromotionController gọi validate()/discountFor()/markUsed() (đã đọc được đầy đủ) và từ
 * các trường của entity Promotion (type/value/minOrderTotal/active/expiresAt/usageLimit/
 * usedCount). Bạn PHẢI đối chiếu lại với hành vi thật đang chạy trên máy bạn (mã giảm %
 * NAMTHANG10, mã giảm tiền DEADLINE20K trong SeedData) trước khi dùng cho báo cáo.
 */
@Service
public class PromotionService {
  private final PromotionRepository repo;

  public PromotionService(PromotionRepository repo) {
    this.repo = repo;
  }

  public Promotion validate(String code, BigDecimal subtotal) {
    Promotion promo = repo.findByCodeIgnoreCase(code)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy mã khuyến mãi \"" + code + "\""));
    if (!promo.active) {
      throw new IllegalArgumentException("Mã khuyến mãi \"" + code + "\" đã ngừng áp dụng");
    }
    if (promo.expiresAt != null && promo.expiresAt.isBefore(Instant.now())) {
      throw new IllegalArgumentException("Mã khuyến mãi \"" + code + "\" đã hết hạn");
    }
    if (promo.usageLimit != null && promo.usedCount >= promo.usageLimit) {
      throw new IllegalArgumentException("Mã khuyến mãi \"" + code + "\" đã hết lượt sử dụng");
    }
    if (subtotal.compareTo(promo.minOrderTotal) < 0) {
      throw new IllegalArgumentException(
          "Đơn hàng cần tối thiểu " + promo.minOrderTotal + "đ để dùng mã \"" + code + "\"");
    }
    return promo;
  }

  public BigDecimal discountFor(Promotion promo, BigDecimal subtotal) {
    BigDecimal discount = promo.type == PromotionType.PERCENT
        ? subtotal.multiply(promo.value).divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN)
        : promo.value;
    return discount.min(subtotal).max(BigDecimal.ZERO);
  }

  @Transactional
  public void markUsed(Promotion promo) {
    promo.usedCount += 1;
    repo.save(promo);
  }
}
