package vn.namthang.loyalty.kafka;

import java.math.BigDecimal;

/**
 * Bản sao cục bộ, CHỈ đọc các field cần thiết, của JSON topic "namthang.order-events" do
 * order-service publish — payload thật là NGUYÊN object CafeOrder (id, code, table,
 * customerId, customer, items, status, total, ...), loyalty-service chỉ quan tâm 4 field
 * dưới đây, các field lạ khác bị bỏ qua an toàn (xem KafkaConsumerConfig). Mỗi service
 * consume giữ 1 bản sao nhỏ như vậy thay vì dùng chung 1 thư viện DTO — xem
 * ARCHITECTURE.md mục 3.2.
 */
public record OrderEventDto(Long id, String code, Long customerId, BigDecimal total, String status) {}
