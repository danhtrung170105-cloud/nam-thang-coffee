package vn.namthang.order.config;

import vn.namthang.order.domain.DiningTable;
import vn.namthang.order.domain.BookingStatus;
import vn.namthang.order.domain.TableStatus;
import vn.namthang.order.repo.DiningTableRepository;
import vn.namthang.order.repo.TableReservationRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.UUID;

/**
 * Sinh 36 bàn trên 6 tầng (T01..T36, mỗi tầng 6 bàn) — tương đương phần dining tables
 * trong SeedData.java gốc (vn.namthang.config.SeedData). Sức chứa xen kẽ 2/4/6 người
 * giống bản gốc để danh sách bàn có đủ loại nhỏ/vừa/lớn cho demo đặt bàn.
 */
@Configuration
public class SeedData {

  @Bean
  CommandLineRunner seedTables(DiningTableRepository tables, TableReservationRepository reservations) {
    return args -> {
      if (tables.count() == 0) {
        int[] capacities = {2, 4, 4, 6, 4, 2};
        for (int i = 1; i <= 36; i++) {
          String code = String.format("T%02d", i);
          int floor = (i - 1) / 6 + 1;
          int capacity = capacities[(i - 1) % capacities.length];
          DiningTable table = new DiningTable(code, "Bàn " + code, capacity,
              UUID.randomUUID().toString().substring(0, 8));
          table.floor = floor;
          tables.save(table);
        }
      }
      // Đồng bộ các lượt đặt có từ phiên bản cũ: bàn đã được đặt cũng phải hiển thị bị khoá.
      reservations.findAll().stream()
          .filter(r -> r.status == BookingStatus.CONFIRMED || r.status == BookingStatus.CHECKED_IN || r.status == BookingStatus.USING)
          .forEach(r -> {
            r.table.status = r.status == BookingStatus.CONFIRMED ? TableStatus.RESERVED : TableStatus.OCCUPIED;
            tables.save(r.table);
          });
    };
  }
}
