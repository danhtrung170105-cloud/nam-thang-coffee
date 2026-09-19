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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.time.Instant;
import java.time.Duration;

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
  private static final Set<PaymentMethod> ONLINE_PAYMENT_METHODS =
      EnumSet.of(PaymentMethod.VNPAY, PaymentMethod.MOMO, PaymentMethod.ZALOPAY);
  private static final Duration ONLINE_PAYMENT_TIMEOUT = Duration.ofMinutes(15);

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
    // Trước đây quét toàn bảng đơn hàng bằng findAll().stream() cho MỖI lần webhook thanh
    // toán (VNPay/Momo/ZaloPay) gọi tới — findByCodeIgnoreCase dùng index unique có sẵn
    // trên cột "code", chỉ đọc đúng 1 dòng.
    CafeOrder order = orders.findByCodeIgnoreCase(orderCode)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + orderCode));

    if (order.paymentStatus == PaymentStatus.PAID) return order;
    if (order.status == OrderStatus.CANCELLED) {
      throw ApiException.conflict("Đơn thanh toán online này đã hết hạn và bị hủy");
    }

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

  /** Cổng trả về giao dịch đã hủy/thất bại: không giữ đơn rác ở quầy thu ngân. */
  @Transactional
  public void cancelUnpaidGatewayOrder(String orderCode) {
    CafeOrder order = getByCode(orderCode);
    if (order.paymentStatus == PaymentStatus.PAID || order.status == OrderStatus.CANCELLED
        || !ONLINE_PAYMENT_METHODS.contains(order.paymentMethod)) return;
    cancelUnpaidOnlineOrder(order);
  }

  @Transactional
  public void cancelUnpaidGatewayOrderForCustomer(Long orderId, CurrentUser principal) {
    if (principal == null || principal.id() == null) throw ApiException.unauthorized("Vui lòng đăng nhập");
    CafeOrder order = get(orderId);
    if (!principal.id().equals(order.customerId)) {
      throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Bạn không có quyền hủy đơn này");
    }
    if (order.paymentStatus == PaymentStatus.PAID || order.status == OrderStatus.CANCELLED
        || !ONLINE_PAYMENT_METHODS.contains(order.paymentMethod)) return;
    cancelUnpaidOnlineOrder(order);
  }

  /** Bảo hiểm khi khách đóng tab hoặc không quay lại từ cổng thanh toán. */
  @Transactional
  public int cancelExpiredOnlinePayments() {
    List<CafeOrder> expired = orders.findByPaymentStatusAndPaymentMethodInAndStatusAndCreatedAtBefore(
        PaymentStatus.PENDING, ONLINE_PAYMENT_METHODS, OrderStatus.CONFIRMED, Instant.now().minus(ONLINE_PAYMENT_TIMEOUT));
    expired.forEach(this::cancelUnpaidOnlineOrder);
    return expired.size();
  }

  private void cancelUnpaidOnlineOrder(CafeOrder order) {
    order.status = OrderStatus.CANCELLED;
    order.items.forEach(item -> item.itemStatus = OrderStatus.CANCELLED);
    order.updatedAt = Instant.now();
    if (order.table != null) {
      order.table.status = TableStatus.AVAILABLE;
      tables.save(order.table);
      events.tableChanged(order.table);
    }
    orders.save(order);
    events.orderChanged(order);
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
      // FIX (race điều kiện): khóa hàng của bàn (SELECT ... FOR UPDATE, xem
      // DiningTableRepository.findByCodeForUpdate) trong suốt transaction tạo đơn này. Nếu 2
      // khách/nhân viên cùng bấm tạo đơn cho CÙNG 1 bàn gần như đồng thời, request thứ hai phải
      // đợi request thứ nhất commit xong (bàn đã có đơn) rồi mới được đọc tiếp — tránh trường hợp
      // cả hai cùng đọc thấy "bàn chưa có đơn" và cùng tạo được 2 đơn trên 1 bàn.
      DiningTable selectedTable = tables.findByCodeForUpdate(req.tableCode())
          .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn " + req.tableCode()));
      table = selectedTable;

      // Trước đây orders.findAll().stream().filter(...) tải TOÀN BỘ đơn hàng (kèm items
      // EAGER) chỉ để kiểm tra 1 bàn có đơn đang mở không — thay bằng truy vấn có điều
      // kiện WHERE ở DB, tránh quét toàn bảng mỗi lần tạo đơn.
      // Bill đã trả xong vẫn có thể đang được pha chế/phục vụ, nhưng không còn là bill
      // mở: khách gọi thêm phải tạo một đơn mới và thanh toán riêng, không được cộng miễn phí.
      CafeOrder existingActive = orders.findFirstByTable_IdAndPaymentStatusAndStatusIn(
          selectedTable.id, PaymentStatus.PENDING, ACTIVE_STATUSES).orElse(null);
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
    if (!ACTIVE_STATUSES.contains(order.status)) {
      throw new IllegalStateException("Đơn đã kết thúc, không thể gọi thêm món");
    }
    if (order.paymentStatus == PaymentStatus.PAID) {
      throw ApiException.conflict("Hóa đơn này đã thanh toán. Vui lòng tạo đơn mới và thanh toán cho món gọi thêm.");
    }
    if (ONLINE_PAYMENT_METHODS.contains(order.paymentMethod)) {
      throw ApiException.conflict("Hóa đơn đang chờ thanh toán online. Vui lòng hoàn tất hoặc hủy giao dịch trước khi gọi thêm món.");
    }
    appendItems(order, items);
    recompute(order);
    reopenBillForAddOns(order);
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
    CafeOrder order = orders.findFirstByTable_IdAndPaymentStatusAndStatusIn(
        table.id, PaymentStatus.PENDING, ACTIVE_STATUSES)
        .orElseThrow(() -> new IllegalStateException("Bàn " + table.code + " chưa có đơn đang phục vụ"));
    if (ONLINE_PAYMENT_METHODS.contains(order.paymentMethod)) {
      throw ApiException.conflict("Bàn đang chờ thanh toán online. Vui lòng hoàn tất hoặc hủy giao dịch trước khi gọi thêm món.");
    }
    appendItems(order, items);
    recompute(order);
    reopenBillForAddOns(order);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  /**
   * Món gọi thêm luôn mở một đợt CONFIRMED độc lập, bất kể đợt cũ đang ở giai đoạn nào
   * (đang pha, đã sẵn sàng, hay đã phục vụ) — để pha chế có thể bắt đầu pha món mới ngay,
   * không phải chờ hay đụng vào các món đợt trước đang xử lý.
   *
   * TRƯỚC ĐÂY: chỉ reset order.status khi order đã SERVED. Nếu khách gọi thêm món lúc đơn
   * đang PREPARING hoặc READY (đợt 1 chưa phục vụ xong), order.status vẫn giữ nguyên
   * PREPARING/READY trong khi món mới có itemStatus = CONFIRMED. Vì transition() so khớp
   * theo order.status (không phải theo itemStatus của từng món), pha chế bấm "Bắt đầu pha
   * chế" cho món mới sẽ bị chặn với lỗi "Không thể chuyển đơn từ PREPARING sang PREPARING" —
   * món gọi thêm bị kẹt, không pha được, cho tới khi đợt 1 phục vụ xong. Giờ luôn reset về
   * CONFIRMED bất kể đợt trước đang ở đâu; món đợt trước giữ nguyên itemStatus của nó nên
   * không bị pha lại hay phục vụ lại.
   */
  private void reopenBillForAddOns(CafeOrder order) {
    boolean wasServed = order.status == OrderStatus.SERVED;
    boolean midFlight = order.status == OrderStatus.PREPARING || order.status == OrderStatus.READY;
    if (!wasServed && !midFlight) return;
    order.status = OrderStatus.CONFIRMED;
    if (wasServed && order.table != null) {
      order.table.status = TableStatus.OCCUPIED;
      tables.save(order.table);
      events.tableChanged(order.table);
    }
  }

  private void appendItems(CafeOrder order, List<ItemRequest> items) {
    // TỐI ƯU HIỆU NĂNG: trước đây mỗi dòng món gọi catalog.getProduct() RIÊNG LẺ — đơn có
    // N món là N lần round-trip HTTP tuần tự sang catalog-service, cộng dồn latency mạng
    // (đặc biệt chậm khi catalog-service đang "nguội" trên Render free tier). Gom lại
    // thành 1 lần gọi getProducts(...) theo danh sách id duy nhất. Sizes cũng được nhớ lại
    // (memoize) theo productId để món trùng lặp trong đơn không gọi lại catalog nhiều lần.
    List<Long> productIds = items.stream().map(ItemRequest::productId).distinct().toList();
    Map<Long, CatalogClient.ProductInfo> productsById = catalog.getProducts(productIds);
    Map<Long, List<CatalogClient.SizeInfo>> sizesByProduct = new HashMap<>();

    List<CatalogClient.ToppingInfo> allToppings = null;
    for (ItemRequest reqItem : items) {
      CatalogClient.ProductInfo product = productsById.get(reqItem.productId());
      if (product == null) throw new NoSuchElementException("Món đã chọn không còn tồn tại");
      if (!product.available()) throw new IllegalStateException("Món \"" + product.name() + "\" hiện đã hết");

      BigDecimal unitPrice = product.basePrice();
      String sizeLabel = reqItem.size();
      if (sizeLabel != null && !sizeLabel.isBlank()) {
        List<CatalogClient.SizeInfo> sizes = sizesByProduct.computeIfAbsent(product.id(), catalog::getSizes);
        CatalogClient.SizeInfo size = sizes.stream()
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

    List<OrderItem> kitchenItems = order.items.stream()
        .filter(item -> item.itemStatus == order.status)
        .toList();
    if (kitchenItems.isEmpty() && target != OrderStatus.COMPLETED && target != OrderStatus.CANCELLED) {
      throw ApiException.conflict("Không có món nào cần chuyển trạng thái");
    }

    if (target == OrderStatus.PREPARING) {
      // Đồng bộ, CHẶN nếu thiếu nguyên liệu — giống hệt bản gốc (xem InventoryClient).
      inventory.ensureAndDeduct(kitchenItems);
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
    kitchenItems.forEach(item -> item.itemStatus = target);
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

  /** Tra cứu 1 đơn theo mã — dùng index unique trên "code" thay vì quét toàn bảng. */
  public CafeOrder getByCode(String code) {
    return orders.findByCodeIgnoreCase(code)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + code));
  }

  public List<CafeOrder> forCustomer(Long userId) {
    return orders.findByCustomerIdOrderByCreatedAtDesc(userId);
  }
}
