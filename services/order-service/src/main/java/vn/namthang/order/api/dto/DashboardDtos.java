package vn.namthang.order.api.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * LƯU Ý: file api/dto/DashboardDtos.java gốc bị lỗi giới hạn độ sâu thư mục khi đồng bộ
 * nên KHÔNG đọc được nguyên văn — suy luận 100% từ cách DashboardService/AiService dùng
 * (đã đọc đầy đủ): Summary(revenueToday, revenueTotal, ordersToday, tổng đơn, đơn đang
 * hoạt động, số nguyên liệu sắp hết, số khách hàng), DayRevenue(ngày, doanh thu, số đơn),
 * ProductRank(id, tên, số lượng bán, doanh thu), HourBucket(giờ, số đơn).
 */
public class DashboardDtos {
  public record Summary(
      BigDecimal revenueToday, BigDecimal revenueThisWeek, BigDecimal revenueThisMonth,
      BigDecimal revenueTotal, long ordersToday, long totalOrders,
      long activeOrders, int lowStockItems, int totalCustomers) {}

  public record DayRevenue(String day, BigDecimal revenue, long orderCount) {}

  public record ProductRank(Long productId, String productName, long quantitySold, BigDecimal revenue) {}

  public record HourBucket(int hour, long orderCount) {}

  public record DashboardResponse(
      Summary summary, List<DayRevenue> revenueByDay, List<ProductRank> topProducts,
      List<ProductRank> slowProducts, List<HourBucket> peakHours) {}
}
