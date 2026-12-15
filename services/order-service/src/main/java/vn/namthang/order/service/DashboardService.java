package vn.namthang.order.service;

import vn.namthang.order.api.dto.DashboardDtos.*;
import vn.namthang.order.domain.CafeOrder;
import vn.namthang.order.domain.OrderItem;
import vn.namthang.order.domain.OrderStatus;
import vn.namthang.order.domain.PaymentStatus;
import vn.namthang.order.repo.OrderRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Tương đương bản gốc (vn.namthang.service.DashboardService), CỘNG THÊM 1 fix: doanh thu
 * (revenueToday/revenueTotal/revenueByDay/xếp hạng món) trước đây chỉ tính đơn đã
 * status=COMPLETED (tức phải xong TOÀN BỘ quy trình pha chế + bấm "hoàn tất" tại quầy) —
 * với đơn thanh toán online (VNPay), tiền vào ngay khi khách thanh toán xong
 * (paymentStatus=PAID) nhưng đơn có thể còn đứng ở "Sẵn sàng"/"Đã phục vụ" nhiều ngày nếu
 * nhân viên quên bấm hoàn tất, khiến "doanh thu hôm nay" báo 0đ dù tiền đã thực nhận. Đổi
 * điều kiện lọc sang paymentStatus=PAID (đúng bản chất "đã thu tiền thật") — với đơn tiền
 * mặt, paymentStatus chỉ chuyển PAID cùng lúc với status=COMPLETED (xem OrderService.pay())
 * nên hành vi đơn tiền mặt KHÔNG đổi, chỉ đơn thanh toán online được tính sớm hơn, đúng hơn.
 * Phần còn lại (doanh thu theo ngày, xếp hạng món, giờ cao điểm) GIỮ NGUYÊN 100%, chỉ khác
 * 2 chỗ vốn phải
 * JOIN sang bảng của service khác ở bản gốc (inventoryService.lowStock().size() và
 * users.findByRole(CUSTOMER).size()) — nay gọi REST nội bộ qua InventoryClient/
 * IdentityClient thay vì gọi thẳng bean cùng process.
 */
@Service
public class DashboardService {
  private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
  private static final DateTimeFormatter DAY_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  private final OrderRepository orders;
  private final InventoryClient inventoryClient;
  private final IdentityClient identityClient;

  public DashboardService(OrderRepository orders, InventoryClient inventoryClient, IdentityClient identityClient) {
    this.orders = orders;
    this.inventoryClient = inventoryClient;
    this.identityClient = identityClient;
  }

  public DashboardResponse build(int days) {
    return build(days, null);
  }

  /**
   * Tạo báo cáo cho khoảng ngày kết thúc tại endDate. Khi không truyền endDate, dùng hôm nay
   * để giữ nguyên hành vi cũ; khi truyền ngày lịch sử, biểu đồ có thể xem lại đúng cả năm.
   */
  public DashboardResponse build(int days, LocalDate endDate) {
    days = Math.max(1, Math.min(days, 366));
    List<CafeOrder> all = orders.findAll();
    // FIX (xem javadoc đầu file): "đã thu tiền thật" = paymentStatus PAID, không phải phải
    // chờ hoàn tất toàn bộ quy trình phục vụ.
    List<CafeOrder> completed = all.stream().filter(o -> o.paymentStatus == PaymentStatus.PAID).toList();

    ZonedDateTime todayStart = ZonedDateTime.now(ZONE).toLocalDate().atStartOfDay(ZONE);
    BigDecimal revenueToday = completed.stream()
        .filter(o -> o.createdAt.isAfter(todayStart.toInstant()))
        .map(o -> o.total).reduce(BigDecimal.ZERO, BigDecimal::add);
    // Tuần tính từ thứ Hai (chuẩn VN), tháng tính từ ngày 1 — cùng múi giờ Asia/Ho_Chi_Minh
    // như todayStart để tránh lệch ranh giới ngày do UTC.
    ZonedDateTime weekStart = todayStart.toLocalDate()
        .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay(ZONE);
    ZonedDateTime monthStart = todayStart.toLocalDate().withDayOfMonth(1).atStartOfDay(ZONE);
    BigDecimal revenueThisWeek = completed.stream()
        .filter(o -> o.createdAt.isAfter(weekStart.toInstant()))
        .map(o -> o.total).reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal revenueThisMonth = completed.stream()
        .filter(o -> o.createdAt.isAfter(monthStart.toInstant()))
        .map(o -> o.total).reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal revenueTotal = completed.stream().map(o -> o.total).reduce(BigDecimal.ZERO, BigDecimal::add);
    long ordersToday = all.stream().filter(o -> o.createdAt.isAfter(todayStart.toInstant())).count();
    // FIX 2 (theo yêu cầu): "ĐƠN ĐANG XỬ LÝ" trước đây đếm MỌI đơn chưa COMPLETED/CANCELLED —
    // gồm cả đơn đã pha xong (READY) hoặc đã phục vụ (SERVED) nhưng lỡ không ai xử lý tiếp
    // trong nhiều ngày, khiến con số này luôn kẹt cao dù bếp không còn việc gì để làm. Chỉ số
    // này nên phản ánh đúng "bếp còn đang xử lý bao nhiêu đơn" — tức đơn chưa pha xong (CREATED/
    // CONFIRMED = chờ pha, PREPARING = đang pha). Đơn đã READY/SERVED là việc của phục vụ/thu
    // ngân, không còn thuộc trách nhiệm bếp, nên không tính vào đây nữa (xem thêm BaristaQueue.jsx
    // — cột "Sẵn sàng phục vụ" cũng chỉ hiện đơn trong ngày với cùng lý do).
    long activeOrders = all.stream()
        .filter(o -> Set.of(OrderStatus.CREATED, OrderStatus.CONFIRMED, OrderStatus.PREPARING).contains(o.status))
        .count();

    Summary summary = new Summary(
        revenueToday, revenueThisWeek, revenueThisMonth, revenueTotal, ordersToday, all.size(), activeOrders,
        (int) inventoryClient.lowStockCount(), (int) identityClient.countByRole("CUSTOMER"));

    List<DayRevenue> revenueByDay = buildRevenueByDay(completed, days, endDate);
    // Hai thẻ hiệu suất phải dùng đúng khoảng thời gian quản lý đang xem, đồng thời không
    // được dùng chung một món. Nếu doanh số bằng nhau, chưa đủ cơ sở gọi món nào là "bán chậm".
    LocalDate reportEnd = endDate == null ? todayStart.toLocalDate() : endDate;
    LocalDate reportStart = reportEnd.minusDays(days - 1L);
    List<ProductRank> ranked = rankProducts(completed.stream()
        .filter(order -> {
          LocalDate orderDate = order.createdAt.atZone(ZONE).toLocalDate();
          return !orderDate.isBefore(reportStart) && !orderDate.isAfter(reportEnd);
        })
        .toList());
    List<ProductRank> descending = ranked.stream()
        .sorted(Comparator.comparingLong(ProductRank::quantitySold).reversed()
            .thenComparing(ProductRank::productName, String.CASE_INSENSITIVE_ORDER))
        .toList();
    int topCount = Math.min(3, (descending.size() + 1) / 2);
    List<ProductRank> top = descending.subList(0, topCount);
    long topCutoff = top.isEmpty() ? Long.MIN_VALUE : top.get(top.size() - 1).quantitySold();
    List<ProductRank> slow = descending.stream()
        .skip(topCount)
        .filter(product -> product.quantitySold() < topCutoff)
        .sorted(Comparator.comparingLong(ProductRank::quantitySold)
            .thenComparing(ProductRank::productName, String.CASE_INSENSITIVE_ORDER))
        .limit(3)
        .toList();
    // Chỉ dùng đơn đã thanh toán trong chính khoảng báo cáo; không tạo các giờ "0 đơn"
    // để lấp biểu đồ vì chúng dễ bị hiểu nhầm là dữ liệu thống kê thực tế.
    List<HourBucket> peakHours = buildPeakHours(completed.stream()
        .filter(order -> {
          LocalDate orderDate = order.createdAt.atZone(ZONE).toLocalDate();
          return !orderDate.isBefore(reportStart) && !orderDate.isAfter(reportEnd);
        })
        .toList());

    return new DashboardResponse(summary, revenueByDay, top, slow, peakHours);
  }

  private List<DayRevenue> buildRevenueByDay(List<CafeOrder> completed, int days, LocalDate endDate) {
    Map<LocalDate, BigDecimal> revenueMap = new LinkedHashMap<>();
    Map<LocalDate, Long> countMap = new LinkedHashMap<>();
    LocalDate cursor = (endDate == null ? ZonedDateTime.now(ZONE).toLocalDate() : endDate).minusDays(days - 1L);
    for (int i = 0; i < days; i++) {
      revenueMap.put(cursor, BigDecimal.ZERO);
      countMap.put(cursor, 0L);
      cursor = cursor.plusDays(1);
    }
    for (CafeOrder order : completed) {
      LocalDate key = order.createdAt.atZone(ZONE).toLocalDate();
      if (revenueMap.containsKey(key)) {
        revenueMap.merge(key, order.total, BigDecimal::add);
        countMap.merge(key, 1L, Long::sum);
      }
    }
    return revenueMap.entrySet().stream()
        .map(e -> new DayRevenue(e.getKey().format(DAY_FMT), e.getValue(), countMap.get(e.getKey())))
        .toList();
  }

  private List<ProductRank> rankProducts(List<CafeOrder> completed) {
    Map<Long, String> names = new HashMap<>();
    Map<Long, long[]> qty = new HashMap<>();
    Map<Long, BigDecimal> revenue = new HashMap<>();
    for (CafeOrder order : completed) {
      for (OrderItem item : order.items) {
        names.put(item.productId, item.productName);
        qty.merge(item.productId, new long[]{item.quantity}, (a, b) -> new long[]{a[0] + b[0]});
        revenue.merge(item.productId, item.lineTotal, BigDecimal::add);
      }
    }
    return names.keySet().stream()
        .map(id -> new ProductRank(id, names.get(id), qty.get(id)[0], revenue.getOrDefault(id, BigDecimal.ZERO)))
        .collect(Collectors.toList());
  }

  private List<HourBucket> buildPeakHours(List<CafeOrder> all) {
    Map<Integer, Long> byHour = all.stream()
        .collect(Collectors.groupingBy(o -> o.createdAt.atZone(ZONE).getHour(), Collectors.counting()));
    // Trả đủ 24 khung giờ để biểu đồ luôn có trục thời gian thực; giờ không phát sinh đơn là 0,
    // không phải dữ liệu giả.
    return java.util.stream.IntStream.range(0, 24)
        .mapToObj(hour -> new HourBucket(hour, byHour.getOrDefault(hour, 0L)))
        .toList();
  }
}
