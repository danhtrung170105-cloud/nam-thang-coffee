package vn.namthang.catalog.config;

import vn.namthang.catalog.domain.*;
import vn.namthang.catalog.repo.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Phần dữ liệu mẫu menu — tương ứng với đoạn categories/products/toppings/promotions trong SeedData.java gốc. */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedCatalog(CategoryRepository categories, ProductRepository products,
      ProductSizeRepository sizes, ToppingRepository toppings, PromotionRepository promotions) {
    return args -> {
      if (categories.count() == 0) {
        Category caPhe = categories.save(new Category("Cà phê", 1));
        Category tra = categories.save(new Category("Trà", 2));
        Category traSua = categories.save(new Category("Trà sữa", 3));
        Category matcha = categories.save(new Category("Matcha", 4));
        Category nuocEp = categories.save(new Category("Nước ép", 5));
        Category sinhTo = categories.save(new Category("Sinh tố", 6));
        Category banh = categories.save(new Category("Bánh & Ăn nhẹ", 7));

        toppings.save(new Topping("Trân châu đen", new BigDecimal("6000")));
        toppings.save(new Topping("Thạch cà phê", new BigDecimal("6000")));
        toppings.save(new Topping("Kem cheese", new BigDecimal("10000")));
        toppings.save(new Topping("Trứng nướng", new BigDecimal("8000")));

        Product cpsd = products.save(new Product("Cà phê sữa đá", caPhe, new BigDecimal("29000"),
            "Cà phê phin truyền thống, đậm vị, hợp gu sinh viên chạy deadline.", "/img/menu/ca-phe-sua-da.svg"));
        sizes.save(new ProductSize(cpsd, "S", BigDecimal.ZERO, true));
        sizes.save(new ProductSize(cpsd, "M", new BigDecimal("5000"), false));
        sizes.save(new ProductSize(cpsd, "L", new BigDecimal("9000"), false));

        Product bacXiu = products.save(new Product("Bạc xỉu", caPhe, new BigDecimal("32000"),
            "Nhiều sữa, ít đắng, dễ uống.", "/img/menu/bac-xiu.svg"));
        sizes.save(new ProductSize(bacXiu, "S", BigDecimal.ZERO, true));
        sizes.save(new ProductSize(bacXiu, "L", new BigDecimal("8000"), false));

        Product matchaLatte = products.save(new Product("Matcha Latte", matcha, new BigDecimal("45000"),
            "Matcha Nhật vị đậm, cân bằng cùng sữa tươi.", "/img/menu/matcha-latte.svg"));
        sizes.save(new ProductSize(matchaLatte, "S", BigDecimal.ZERO, true));
        sizes.save(new ProductSize(matchaLatte, "L", new BigDecimal("10000"), false));

        Product traDaoCamSa = products.save(new Product("Trà đào cam sả", tra, new BigDecimal("42000"),
            "Trà đào thanh mát, thêm cam và sả tươi.", "/img/menu/tra-dao-cam-sa.svg"));
        sizes.save(new ProductSize(traDaoCamSa, "S", BigDecimal.ZERO, true));
        sizes.save(new ProductSize(traDaoCamSa, "L", new BigDecimal("8000"), false));

        Product traSuaTC = products.save(new Product("Trà sữa trân châu", traSua, new BigDecimal("39000"),
            "Trà sữa truyền thống với trân châu đen dẻo dai.", "/img/menu/tra-sua-tran-chau.svg"));
        sizes.save(new ProductSize(traSuaTC, "S", BigDecimal.ZERO, true));
        sizes.save(new ProductSize(traSuaTC, "L", new BigDecimal("6000"), false));

        products.save(new Product("Nước cam ép", nuocEp, new BigDecimal("35000"),
            "Cam tươi ép nguyên chất, không đường hoá học.", "/img/menu/nuoc-cam-ep.svg"));

        products.save(new Product("Sinh tố xoài", sinhTo, new BigDecimal("38000"),
            "Xoài chín xay cùng sữa tươi, sánh mịn.", "/img/menu/sinh-to-xoai.svg"));

        products.save(new Product("Bánh croissant bơ", banh, new BigDecimal("28000"),
            "Bánh sừng bò bơ Pháp, ăn kèm cà phê buổi sáng.", "/img/menu/banh-croissant.svg"));

        products.save(new Product("Bánh flan caramel", banh, new BigDecimal("22000"),
            "Vị béo mịn truyền thống, topping caramel.", "/img/menu/banh-flan.svg"));
      }

      if (promotions.count() == 0) {
        Promotion welcome = new Promotion();
        welcome.code = "NAMTHANG10";
        welcome.description = "Giảm 10% cho hoá đơn từ 50.000đ — mừng sinh viên quay lại trường.";
        welcome.type = PromotionType.PERCENT;
        welcome.value = new BigDecimal("10");
        welcome.minOrderTotal = new BigDecimal("50000");
        welcome.active = true;
        welcome.expiresAt = Instant.now().plus(180, ChronoUnit.DAYS);
        promotions.save(welcome);

        Promotion flat = new Promotion();
        flat.code = "DEADLINE20K";
        flat.description = "Giảm thẳng 20.000đ cho hoá đơn từ 100.000đ.";
        flat.type = PromotionType.AMOUNT;
        flat.value = new BigDecimal("20000");
        flat.minOrderTotal = new BigDecimal("100000");
        flat.active = true;
        flat.expiresAt = Instant.now().plus(90, ChronoUnit.DAYS);
        promotions.save(flat);
      }
    };
  }
}
