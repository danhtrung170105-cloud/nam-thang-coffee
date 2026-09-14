package vn.namthang.order.service;

import vn.namthang.order.api.dto.OrderDtos.CreateOrderRequest;
import vn.namthang.order.api.dto.OrderDtos.ItemRequest;
import vn.namthang.order.domain.*;
import vn.namthang.order.exception.ApiException;
import vn.namthang.order.kafka.OrderEventsProducer;
import vn.namthang.order.repo.DiningTableRepository;
import vn.namthang.order.repo.OrderRepository;
import vn.namthang.order.repo.PaymentRepository;
import vn.namthang.order.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;

/**
 * Tương đương bản gốc (vn.namthang.service.OrderService) — TOÀN BỘ quy tắc nghiệp vụ
 * (trạng thái hợp lệ theo vai trò, kiểm tra bàn đang có đơn, snapshot giá món, áp mã
 * khuyến mãi, đổi điểm tích luỹ) được giữ NGUYÊN. Khác biệt DUY NHẤT: dữ liệu món/kho/
 * điểm không còn truy cập trực tiếp qua JPA repository cùng DB, mà qua RestClient sang
 * catalog-service/inventory-service/loyalty-service (xem CatalogClient/InventoryClient/
 * LoyaltyClient) — những lời gọi này vẫn ĐỒNG BỘ và CHẶN giống hệt bản gốc ở đúng những
 * chỗ bản gốc chặn (thiếu kho, không đủ điểm, mã khuyến mãi không hợp lệ).
 */
@Service
public class OrderService {
  private final OrderRepository orders;
  private final DiningTableRepository tables;
  private final PaymentRepository payments;
  private final CatalogClient catalog;
  private final InventoryClient inventory;
  private final LoyaltyClient loyalty;
  private final OrderEventsProducer events;

  private static final Set<OrderStatus> ACTIVE_STATUSES =
      EnumSet.of(OrderStatus.CREATED, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.SERVED);

  private static final Map<OrderStatus, Map<OrderStatus, Set<Role>>> TRANSITIONS = new EnumMap<>(OrderStatus.class);

  static {
    TRANSITIONS.put(OrderStatus.CONFIRMED, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.PREPARING, EnumSet.of(Role.BARISTA, Role.MANAGER, Role.OWNER),
        OrderStatus.CANCELLED, EnumSet.of(Role.STAFF, Role.MANAGER, Role.CASHIER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.PREPARING, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.READY, EnumSet.of(Role.BARISTA, Role.MANAGER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.READY, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.SERVED, EnumSet.of(Role.STAFF, Role.CASHIER, Role.MANAGER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.SERVED, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.COMPLETED, EnumSet.of(Role.CASHIER, Role.MANAGER, Role.OWNER, Role.STAFF)));
  }

  public OrderService(OrderRepository orders, DiningTableRepository tables, PaymentRepository payments,
      CatalogClient catalog, InventoryClient inventory, LoyaltyClient loyalty, OrderEventsProducer events) {
    this.orders = orders;
    this.tables = tables;
    this.payments = payments;
    this.catalog = catalog;
    this.inventory = inventory;
    this.loyalty = loyalty;
    this.events = events;
  }

  @Transactional
  public CafeOrder pay(Long orderId, String methodRaw, CurrentUser principal) {
    CafeOrder order = get(orderId);
    if (order.status != OrderStatus.SERVED) {
      throw new IllegalStateException("Chỉ thanh toán đơn đã ở trạng thái SERVED");
    }

    if (order.paymentStatus != PaymentStatus.PAID) {
      PaymentMethod method;
      try {
        method = PaymentMethod.valueOf(methodRaw.toUpperCase());
      } catch (IllegalArgumentException ex) {
        throw new IllegalArgumentException("Phương thức thanh toán không hợp lệ");
      }
      order.paymentMethod = method;

      Payment payment = new Payment();
      payment.order = order;
      payment.method = method;
      payment.amount = order.total;
      payment.status = PaymentStatus.PAID;
      payment.paidAt = java.time.Instant.now();
      if (principal != null) {
        payment.cashierId = principal.id();
        payment.cashierName = principal.email();
      }
      payments.save(payment);
    }

    return transition(orderId, OrderStatus.COMPLETED, principal);
  }

  /** payment-service gọi (sau khi tự xác minh chữ ký VNPay) khi khách trả trước qua IPN — xem InternalOrderController. */
  @Transactional
  public CafeOrder markPaidByGateway(String orderCode, PaymentMethod method, BigDecimal amount) {
    CafeOrder order = orders.findAll().stream()
        .filter(o -> o.code.equalsIgnoreCase(orderCode))
        .findFirst()
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + orderCode));

    if (order.paymentStatus == PaymentStatus.PAID) return order;

    order.paymentMethod = method;
    order.paymentStatus = PaymentStatus.PAID;

    Payment payment = new Payment();
    payment.order = order;
    payment.method = method;
    payment.amount = amount;
    payment.status = PaymentStatus.PAID;
    payment.paidAt = java.time.Instant.now();
    payments.save(payment);

    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  @Transactional
  public CafeOrder create(CreateOrderRequest req, CurrentUser principal) {
    OrderType orderType = req.orderType() == null ? OrderType.DINE_IN : req.orderType();

    CafeOrder order = new CafeOrder();
    order.code = "NT-" + (System.currentTimeMillis() % 1_000_000);
    order.orderType = orderType;
    order.note = req.note();
    order.status = OrderStatus.CONFIRMED;
    try {
      order.paymentMethod = req.paymentMethod() == null || req.paymentMethod().isBlank()
          ? PaymentMethod.CASH
          : PaymentMethod.valueOf(req.paymentMethod().trim().toUpperCase());
    } catch (IllegalArgumentException ex) {
      throw new IllegalArgumentException("Phương thức thanh toán không hợp lệ");
    }

    DiningTable table = null;
    if (orderType == OrderType.DINE_IN) {
      if (req.tableCode() == null || req.tableCode().isBlank()) {
        throw new IllegalArgumentException("Vui lòng nhập mã bàn cho đơn uống tại quán");
      }
      DiningTable selectedTable = tables.findByCode(req.tableCode())
          .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn " + req.tableCode()));
      table = selectedTable;

      CafeOrder existingActive = orders.findAll().stream()
          .filter(o -> o.table != null && o.table.id.equals(selectedTable.id) && ACTIVE_STATUSES.contains(o.status))
          .findFirst().orElse(null);
      if (existingActive != null) {
        throw ApiException.conflict("Bàn " + table.code + " đang có đơn #" + existingActive.code
            + " chưa hoàn tất. Hãy gọi thêm món vào đơn hiện tại.");
      }
      order.table = table;
    } else {
      if (req.customerPhone() == null || req.customerPhone().isBlank()) {
        throw new IllegalArgumentException("Vui lòng nhập số điện thoại liên hệ");
      }
      if (orderType == OrderType.DELIVERY && (req.deliveryAddress() == null || req.deliveryAddress().isBlank())) {
        throw new IllegalArgumentException("Vui lòng nhập địa chỉ giao hàng");
      }
      order.customerName = req.customerName();
      order.customerPhone = req.customerPhone();
      order.deliveryAddress = orderType == OrderType.DELIVERY ? req.deliveryAddress() : null;
    }

    // Một tài khoản nhân sự cũng có thể dùng giao diện khách để tự đặt món. Gắn đơn
    // với bất kỳ người dùng đã đăng nhập nào để lịch sử đơn không biến mất theo vai trò.
    if (principal != null) {
      order.customerId = principal.id();
    }

    appendItems(order, req.items());

    if (req.promotionCode() != null && !req.promotionCode().isBlank()) {
      applyPromotion(order, req.promotionCode());
    } else {
      recompute(order);
    }

    int redeemPoints = req.redeemPoints() == null ? 0 : req.redeemPoints();
    if (redeemPoints > 0) {
      if (order.customerId == null) {
        throw new IllegalArgumentException("Cần đăng nhập bằng tài khoản khách hàng để dùng điểm tích luỹ");
      }
      if (loyalty.balanceOf(order.customerId) < redeemPoints) {
        throw new IllegalArgumentException("Không đủ điểm tích luỹ để đổi");
      }
      BigDecimal loyaltyDiscount = LoyaltyMath.discountForPoints(redeemPoints);
      if (loyaltyDiscount.compareTo(order.total) > 0) loyaltyDiscount = order.total;
      order.loyaltyPointsUsed = redeemPoints;
      order.loyaltyDiscount = loyaltyDiscount;
      order.total = order.total.subtract(loyaltyDiscount).max(BigDecimal.ZERO);

      // Trừ điểm TRƯỚC KHI lưu đơn (khác thứ tự bản gốc): vì mỗi service có transaction
      // DB riêng, nếu trừ điểm thất bại (hết điểm do race condition/lỗi mạng) mà đơn đã
      // lỡ lưu rồi thì sẽ để lại 1 đơn có giảm giá "ma" không tương ứng điểm thật đã trừ.
      // Gọi trước rồi mới save() giúp @Transactional rollback sạch phía order-service nếu
      // bước này thất bại — giảm rủi ro lệch dữ liệu giữa 2 service (chi tiết: xem
      // ARCHITECTURE.md mục 9, đây là đánh đổi hợp lý cho phạm vi đồ án, không phải giải
      // pháp saga/2PC đầy đủ).
      loyalty.redeem(order.customerId, redeemPoints, null);
    }

    if (table != null) {
      table.status = TableStatus.OCCUPIED;
      tables.save(table);
      events.tableChanged(table);
    }
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  @Transactional
  public CafeOrder addItems(Long orderId, List<ItemRequest> items) {
    CafeOrder order = get(orderId);
    if (!ACTIVE_STATUSES.contains(order.status) || order.status == OrderStatus.SERVED) {
      throw new IllegalStateException("Đơn đã phục vụ/thanh toán, không thể gọi thêm món");
    }
    appendItems(order, items);
    recompute(order);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  /**
   * Dành cho khách quét QR tại bàn. Một bàn chỉ có một đơn đang mở nên không bắt khách
   * phải biết mã hoặc id đơn: hệ thống tự tìm đúng đơn và gộp món gọi thêm vào đó.
   */
  @Transactional
  public CafeOrder addItemsToActiveTable(String tableCode, List<ItemRequest> items) {
    if (tableCode == null || tableCode.isBlank()) {
      throw new IllegalArgumentException("Vui lòng nhập mã bàn để gọi thêm món");
    }
    DiningTable table = tables.findByCode(tableCode.trim())
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn " + tableCode));
    CafeOrder order = orders.findFirstByTable_IdAndStatusIn(table.id, ACTIVE_STATUSES)
        .orElseThrow(() -> new IllegalStateException("Bàn " + table.code + " chưa có đơn đang phục vụ"));
    if (order.status == OrderStatus.SERVED) {
      throw new IllegalStateException("Đơn đã chuyển sang thanh toán, không thể gọi thêm món");
    }
    appendItems(order, items);
    recompute(order);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  private void appendItems(CafeOrder order, List<ItemRequest> items) {
    List<CatalogClient.ToppingInfo> allToppings = null;
    for (ItemRequest reqItem : items) {
      CatalogClient.ProductInfo product = catalog.getProduct(reqItem.productId());
      if (!product.available()) throw new IllegalStateException("Món \"" + product.name() + "\" hiện đã hết");

      BigDecimal unitPrice = product.basePrice();
      String sizeLabel = reqItem.size();
      if (sizeLabel != null && !sizeLabel.isBlank()) {
        CatalogClient.SizeInfo size = catalog.getSizes(product.id()).stream()
            .filter(s -> s.label().equalsIgnoreCase(sizeLabel))
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Size \"" + sizeLabel + "\" không hợp lệ cho món này"));
        unitPrice = unitPrice.add(size.priceDelta());
      }

      StringBuilder toppingNames = new StringBuilder();
      if (reqItem.toppings() != null && !reqItem.toppings().isEmpty()) {
        if (allToppings == null) allToppings = catalog.getToppings();
        for (String toppingName : reqItem.toppings()) {
          CatalogClient.ToppingInfo topping = allToppings.stream()
              .filter(t -> t.name().equalsIgnoreCase(toppingName) && t.available())
              .findFirst()
              .orElseThrow(() -> new IllegalArgumentException("Topping \"" + toppingName + "\" không khả dụng"));
          unitPrice = unitPrice.add(topping.price());
          if (toppingNames.length() > 0) toppingNames.append(", ");
          toppingNames.append(topping.name());
        }
      }

      OrderItem item = new OrderItem();
      item.order = order;
      item.productId = product.id();
      item.productName = product.name();
      item.size = sizeLabel;
      item.toppings = toppingNames.toString();
      item.quantity = reqItem.quantity();
      item.unitPrice = unitPrice;
      item.lineTotal = unitPrice.multiply(BigDecimal.valueOf(reqItem.quantity()));
      item.itemStatus = OrderStatus.CONFIRMED;
      order.items.add(item);
    }
  }

  private void applyPromotion(CafeOrder order, String code) {
    BigDecimal subtotal = order.items.stream().map(i -> i.lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    CatalogClient.PromotionValidateResponse promo = catalog.validatePromotion(code, subtotal);
    order.promotionId = promo.promotionId();
    order.promotionCode = promo.code();
    order.promotionDescription = promo.description();
    order.subtotal = subtotal;
    order.discount = promo.discount();
    order.total = promo.newTotal();
    catalog.markPromotionUsed(promo.promotionId());
  }

  private void recompute(CafeOrder order) {
    BigDecimal subtotal = order.items.stream().map(i -> i.lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    order.subtotal = subtotal;
    order.discount = BigDecimal.ZERO;
    order.total = subtotal.max(BigDecimal.ZERO);
  }

  @Transactional
  public CafeOrder transition(Long orderId, OrderStatus target, CurrentUser principal) {
    CafeOrder order = get(orderId);
    Role role = Role.valueOf(principal.role());

    Map<OrderStatus, Set<Role>> allowed = TRANSITIONS.get(order.status);
    if (allowed == null || !allowed.containsKey(target) || !allowed.get(target).contains(role)) {
      throw ApiException.conflict("Không thể chuyển đơn từ " + order.status + " sang " + target + " với vai trò " + role);
    }

    if (target == OrderStatus.PREPARING) {
      // Đồng bộ, CHẶN nếu thiếu nguyên liệu — giống hệt bản gốc (xem InventoryClient).
      inventory.ensureAndDeduct(order.items);
    }
    if (target == OrderStatus.SERVED && order.table != null) {
      order.table.status = TableStatus.PAYMENT_PENDING;
      tables.save(order.table);
      events.tableChanged(order.table);
    }
    if (target == OrderStatus.COMPLETED) {
      order.paymentStatus = PaymentStatus.PAID;
      // KHÁC bản gốc: KHÔNG gọi loyalty.earnFromOrder() đồng bộ ở đây — order-service chỉ
      // publish sự kiện (events.orderChanged() bên dưới), loyalty-service tự lắng nghe và
      // tích điểm bất đồng bộ. Xem ARCHITECTURE.md mục 2 & 3.2.
      if (order.table != null) {
        // Thu tiền xong chưa có nghĩa bàn sẵn sàng cho khách mới. Giữ bàn ở trạng
        // thái CLEANING để nhân viên chủ động xác nhận đã dọn/đặt lại bàn tại sơ đồ.
        order.table.status = TableStatus.CLEANING;
        tables.save(order.table);
        events.tableChanged(order.table);
      }
    }
    if (target == OrderStatus.CANCELLED && order.table != null) {
      order.table.status = TableStatus.AVAILABLE;
      tables.save(order.table);
      events.tableChanged(order.table);
    }

    order.status = target;
    order.items.forEach(i -> i.itemStatus = target);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  public CafeOrder get(Long id) {
    return orders.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn hàng"));
  }

  public List<CafeOrder> all() {
    return orders.findAll();
  }

  public List<CafeOrder> forCustomer(Long userId) {
    return orders.findByCustomerIdOrderByCreatedAtDesc(userId);
  }
}
