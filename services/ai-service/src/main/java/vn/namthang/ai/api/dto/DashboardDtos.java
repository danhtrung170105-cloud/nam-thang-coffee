package vn.namthang.ai.api.dto;

import java.math.BigDecimal;
import java.util.List;

/** Mirror y hệt order-service/api/dto/DashboardDtos.java — chỉ để deserialize response từ DashboardClient. */
public class DashboardDtos {
  public record Summary(
      BigDecimal revenueToday, BigDecimal revenueTotal, long ordersToday, long totalOrders,
      long activeOrders, int lowStockItems, int totalCustomers) {}

  public record DayRevenue(String day, BigDecimal revenue, long orderCount) {}

  public record ProductRank(Long productId, String productName, long quantitySold, BigDecimal revenue) {}

  public record HourBucket(int hour, long orderCount) {}

  public record DashboardResponse(
      Summary summary, List<DayRevenue> revenueByDay, List<ProductRank> topProducts,
      List<ProductRank> slowProducts, List<HourBucket> peakHours) {}
}
