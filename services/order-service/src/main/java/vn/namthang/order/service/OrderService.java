package vn.namthang.order.service;

import vn.namthang.order.api.dto.OrderDtos.CreateOrderRequest;
import vn.namthang.order.api.dto.OrderDtos.ItemRequest;
import vn.namthang.order.api.dto.OrderDtos.UpdateOrderContactRequest;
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
import java.util.regex.Pattern;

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
      EnumSet.of(PaymentMethod.VNPAY);
  private static final Duration ONLINE_PAYMENT_TIMEOUT = Duration.ofMinutes(15);
  private static final Pattern VIETNAM_PHONE = Pattern.compile("^(?:\\+84|0)(?:3|5|7|8|9)\\d{8}$");

  private static final Map<OrderStatus, Map<OrderStatus, Set<Role>>> TRANSITIONS = new EnumMap<>(OrderStatus.class);

  static {
    TRANSITIONS.put(OrderStatus.CREATED, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.CONFIRMED, EnumSet.of(Role.BARISTA, Role.CASHIER, Role.MANAGER, Role.OWNER),
        OrderStatus.CANCELLED, EnumSet.of(Role.BARISTA, Role.CASHIER, Role.MANAGER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.CONFIRMED, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.PREPARING, EnumSet.of(Role.BARISTA, Role.MANAGER, Role.OWNER),
        OrderStatus.CANCELLED, EnumSet.of(Role.BARISTA, Role.CASHIER, Role.MANAGER, Role.OWNER)));
    // MỚI (huỷ khi bấm nhầm "Bắt đầu pha chế"): cho phép huỷ cả khi đơn đang PREPARING,
    // không chỉ từ CONFIRMED như trước — dành cho lúc pha chế bấm nhầm nút nhưng CHƯA
    // thật sự pha món, để tránh đơn treo ở "Đang pha chế" làm khách hiểu nhầm là đang
    // được làm. Hệ thống không thể tự biết barista đã động tay pha hay chưa nên tin vào
    // phán đoán của người bấm — giống các cơ chế ghi đè thủ công khác trong hệ thống.
    TRANSITIONS.put(OrderStatus.PREPARING, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.READY, EnumSet.of(Role.BARISTA, Role.MANAGER, Role.OWNER),
        OrderStatus.CANCELLED, EnumSet.of(Role.BARISTA, Role.CASHIER, Role.MANAGER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.READY, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.SERVED, EnumSet.of(Role.CASHIER, Role.MANAGER, Role.OWNER)));
    TRANSITIONS.put(OrderStatus.SERVED, Map.<OrderStatus, Set<Role>>of(
        OrderStatus.COMPLETED, EnumSet.of(Role.CASHIER, Role.MANAGER, Role.OWNER)));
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
    if (order.status == OrderStatus.CANCELLED || order.status == OrderStatus.COMPLETED) {
      throw new IllegalStateException("Đơn đã kết thúc, không thể thu tiền thêm");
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
      order.paymentStatus = PaymentStatus.PAID;
    }

    if (order.status == OrderStatus.SERVED) {
      return transition(orderId, OrderStatus.COMPLETED, principal);
    }
    // Trả trước chỉ ghi nhận tiền; pha chế và phục vụ tiếp tục theo trạng thái hiện tại.
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  /** payment-service gọi (sau khi tự xác minh chữ ký VNPay) khi khách trả trước qua IPN — xem InternalOrderController. */
  @Transactional
  public CafeOrder markPaidByGateway(String orderCode, PaymentMethod method, BigDecimal amount) {
    // Trước đây quét toàn bảng đơn hàng bằng findAll().stream() cho MỖI lần webhook thanh
    // toán (VNPay) gọi tới — findByCodeIgnoreCase dùng index unique có sẵn
    // trên cột "code", chỉ đọc đúng 1 dòng.
    CafeOrder order = orders.findByCodeForUpdate(orderCode)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn " + orderCode));

    if (method != PaymentMethod.VNPAY || order.paymentMethod != method
        || amount == null || amount.signum() <= 0 || amount.compareTo(order.total) != 0) {
      throw new IllegalArgumentException("Thông tin thanh toán không khớp phương thức hoặc số tiền của đơn");
    }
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
    // MỚI: đơn thanh toán online quá hạn ở đây luôn còn CONFIRMED (điều kiện lọc của
    // cancelExpiredOnlinePayments() phía trên), nghĩa là chưa món nào được pha — hoàn lại
    // toàn bộ nguyên liệu đã trừ lúc đặt hàng.
    refundRedeemedPointsIfNeeded(order);
    inventory.refund(order.items, order.code);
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
    return createOrder(req, principal, false);
  }

  @Transactional
  public CafeOrder createForGuest(CreateOrderRequest req, CurrentUser principal) {
    if (principal == null || !java.util.Set.of("CASHIER", "MANAGER", "OWNER").contains(principal.role())) {
      throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Chỉ nhân viên phục vụ được tạo đơn hộ khách");
    }
    if (req.orderType() != OrderType.DINE_IN || !"CASH".equals(req.paymentMethod())
        || (req.redeemPoints() != null && req.redeemPoints() != 0)) {
      throw new IllegalArgumentException("Đơn hộ khách tại bàn thanh toán tại quầy và không dùng điểm của nhân viên");
    }
    return createOrder(req, principal, true);
  }

  private CafeOrder createOrder(CreateOrderRequest req, CurrentUser principal, boolean forGuest) {
    OrderType orderType = req.orderType() == null ? OrderType.DINE_IN : req.orderType();

    CafeOrder order = new CafeOrder();
    order.code = "NT-" + java.util.UUID.randomUUID().toString().replace("-", "").toUpperCase();
    order.orderType = orderType;
    order.note = req.note();
    order.status = OrderStatus.CREATED;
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
      if (table.status == TableStatus.UNAVAILABLE || table.status == TableStatus.CLEANING
          || table.status == TableStatus.RESERVED) {
        throw ApiException.conflict("Bàn này chưa sẵn sàng phục vụ. Vui lòng liên hệ nhân viên");
      }

      // Trước đây orders.findAll().stream().filter(...) tải TOÀN BỘ đơn hàng (kèm items
      // EAGER) chỉ để kiểm tra 1 bàn có đơn đang mở không — thay bằng truy vấn có điều
      // kiện WHERE ở DB, tránh quét toàn bảng mỗi lần tạo đơn.
      // Chỉ một bill tiền mặt chưa bắt đầu pha mới được nhận món gọi thêm. Khi barista đã
      // bấm pha (PREPARING trở đi), khách phải tạo bill mới để chọn thanh toán riêng.
      CafeOrder mergeableBill = orders.findFirstByTable_IdAndPaymentStatusAndPaymentMethodAndStatusInOrderByCreatedAtDesc(
          selectedTable.id, PaymentStatus.PENDING, PaymentMethod.CASH, List.of(OrderStatus.CONFIRMED)).orElse(null);
      // Nhân viên có thể chủ động đặt lại bàn khi khách rời sớm. Bill cũ vẫn giữ để
      // thu ngân thanh toán, nhưng không được kéo món của lượt khách mới vào bill đó.
      if (mergeableBill != null && selectedTable.status != TableStatus.AVAILABLE) {
        throw ApiException.conflict("Bàn " + table.code + " đang có đơn #" + mergeableBill.code
            + " chưa bắt đầu pha. Hãy gọi thêm món vào đơn hiện tại.");
      }
      CafeOrder pendingOnlineBill = orders.findFirstByTable_IdAndPaymentStatusAndPaymentMethodInAndStatusIn(
          selectedTable.id, PaymentStatus.PENDING, ONLINE_PAYMENT_METHODS, ACTIVE_STATUSES).orElse(null);
      if (pendingOnlineBill != null && selectedTable.status != TableStatus.AVAILABLE) {
        throw ApiException.conflict("Bàn " + table.code + " đang chờ thanh toán online cho đơn #"
            + pendingOnlineBill.code + ". Vui lòng hoàn tất hoặc hủy giao dịch trước.");
      }
      order.table = table;
    } else {
      String customerPhone = req.customerPhone() == null ? "" : req.customerPhone().trim().replaceAll("[\\s.-]", "");
      if (customerPhone.isBlank()) {
        throw new IllegalArgumentException("Vui lòng nhập số điện thoại liên hệ");
      }
      if (!VIETNAM_PHONE.matcher(customerPhone).matches()) {
        throw new IllegalArgumentException("Số điện thoại Việt Nam không đúng định dạng");
      }
      if (orderType == OrderType.DELIVERY && (req.deliveryAddress() == null || req.deliveryAddress().isBlank())) {
        throw new IllegalArgumentException("Vui lòng nhập địa chỉ giao hàng");
      }
      order.customerName = req.customerName();
      order.customerPhone = customerPhone;
      order.deliveryAddress = orderType == OrderType.DELIVERY ? req.deliveryAddress() : null;
    }

    // Một tài khoản nhân sự cũng có thể dùng giao diện khách để tự đặt món. Gắn đơn
    // với bất kỳ người dùng đã đăng nhập nào để lịch sử đơn không biến mất theo vai trò.
    if (forGuest) {
      order.waiterId = principal.id();
      order.customerName = req.customerName() == null || req.customerName().isBlank() ? "Khách vãng lai" : req.customerName().trim();
    } else if (principal != null) {
      order.customerId = principal.id();
    }

    List<OrderItem> newItems = appendItems(order, req.items());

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
      BigDecimal maximumLoyaltyDiscount = order.total.multiply(new BigDecimal("0.50"));
      if (loyaltyDiscount.compareTo(maximumLoyaltyDiscount) > 0) {
        throw new IllegalArgumentException("Điểm tích luỹ chỉ được giảm tối đa 50% giá trị đơn hàng sau khuyến mãi");
      }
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
      // Lưu trước để có orderId làm khoá idempotent cho giao dịch trừ/hoàn điểm.
      // Nếu loyalty từ chối, transaction cục bộ sẽ rollback đơn vừa tạo.
      orders.saveAndFlush(order);
      loyalty.redeem(order.customerId, redeemPoints, order.id);
    }

    // MỚI (quy trình quản lý nguyên liệu, mục 6+7): kiểm tra + khoá + trừ kho NGAY lúc
    // khách "Đặt hàng", không đợi tới lúc pha chế nữa (xem InventoryClient/InventoryService
    // bên inventory-service). Đặt sau loyalty.redeem() — cùng lý do đã ghi ở đó: đây cũng
    // là lời gọi sang service khác, không tự rollback theo transaction cục bộ của
    // order-service, nên phải đứng sau các bước có thể thất bại vì lý do nghiệp vụ khác
    // (mã khuyến mãi, điểm tích luỹ) để đơn bị từ chối sớm không lỡ trừ kho/điểm nhầm.
    try {
      inventory.ensureAndDeduct(newItems, order.code);
    } catch (RuntimeException ex) {
      // Đã trừ điểm nhưng kho không thể giữ nguyên liệu: hoàn lại ngay trước khi
      // transaction đơn hàng rollback để khách không mất điểm cho một đơn không tạo được.
      refundRedeemedPointsIfNeeded(order);
      throw ex;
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
  public CafeOrder updateCustomerContact(Long orderId, UpdateOrderContactRequest req, CurrentUser principal) {
    if (principal == null || principal.id() == null) throw ApiException.unauthorized("Vui lòng đăng nhập để sửa thông tin đơn");
    CafeOrder order = get(orderId);
    if (!principal.id().equals(order.customerId)) throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Bạn không có quyền sửa đơn này");
    if (order.status != OrderStatus.CREATED && order.status != OrderStatus.CONFIRMED) {
      throw ApiException.conflict("Đơn đã bắt đầu pha chế nên không thể sửa thông tin");
    }

    String phone = req.customerPhone() == null ? "" : req.customerPhone().trim().replaceAll("[\\s.-]", "");
    if (order.orderType != OrderType.DINE_IN) {
      if (!VIETNAM_PHONE.matcher(phone).matches()) {
        throw new IllegalArgumentException("Số điện thoại Việt Nam không đúng định dạng");
      }
      if (order.orderType == OrderType.DELIVERY && (req.deliveryAddress() == null || req.deliveryAddress().isBlank())) {
        throw new IllegalArgumentException("Vui lòng nhập địa chỉ giao hàng");
      }
      order.customerName = req.customerName() == null ? null : req.customerName().trim();
      order.customerPhone = phone;
      order.deliveryAddress = order.orderType == OrderType.DELIVERY ? req.deliveryAddress().trim() : null;
    }
    order.note = req.note() == null || req.note().isBlank() ? null : req.note().trim();
    order.updatedAt = Instant.now();
    CafeOrder saved = orders.save(order);
    events.orderChanged(saved);
    return saved;
  }

  @Transactional
  public CafeOrder updateCustomerItems(Long orderId, List<ItemRequest> requestedItems, CurrentUser principal) {
    if (principal == null || principal.id() == null) throw ApiException.unauthorized("Vui lòng đăng nhập để sửa đơn");
    CafeOrder order = get(orderId);
    if (!principal.id().equals(order.customerId)) throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Bạn không có quyền sửa đơn này");
    if (order.status != OrderStatus.CREATED && order.status != OrderStatus.CONFIRMED) {
      throw ApiException.conflict("Đơn đã bắt đầu pha chế nên không thể sửa món");
    }
    if (order.discount.signum() > 0 || order.loyaltyDiscount.signum() > 0) {
      throw ApiException.conflict("Đơn đã dùng ưu đãi hoặc điểm. Vui lòng liên hệ quán để được hỗ trợ chỉnh món");
    }

    List<OrderItem> previousItems = new java.util.ArrayList<>(order.items);
    order.items.clear();
    List<OrderItem> replacementItems;
    try {
      replacementItems = appendItems(order, requestedItems);
    } catch (RuntimeException ex) {
      order.items.clear();
      order.items.addAll(previousItems);
      throw ex;
    }
    // Giữ phần nguyên liệu cũ cho đến khi kho chấp nhận toàn bộ lượng mới. Như vậy nếu
    // lượng tăng vượt tồn, thao tác bị từ chối mà không làm lệch kho hoặc mất món cũ.
    inventory.ensureAndDeduct(replacementItems, order.code + "-edit");
    inventory.refund(previousItems, order.code);
    recompute(order);
    order.updatedAt = Instant.now();
    CafeOrder saved = orders.save(order);
    events.orderChanged(saved);
    return saved;
  }

  @Transactional
  public CafeOrder cancelByCustomer(Long orderId, CurrentUser principal) {
    if (principal == null || principal.id() == null) throw ApiException.unauthorized("Vui lòng đăng nhập để hủy đơn");
    CafeOrder order = get(orderId);
    if (order.paymentStatus == PaymentStatus.PAID) {
      throw ApiException.conflict("Đơn đã thanh toán. Vui lòng liên hệ quán để được hỗ trợ hủy và hoàn tiền");
    }
    if (!principal.id().equals(order.customerId)) throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Bạn không có quyền hủy đơn này");
    if (order.status != OrderStatus.CREATED && order.status != OrderStatus.CONFIRMED) {
      throw ApiException.conflict("Đơn đã bắt đầu pha chế nên không thể hủy trực tuyến");
    }
    refundRedeemedPointsIfNeeded(order);
    inventory.refund(order.items, order.code);
    order.status = OrderStatus.CANCELLED;
    order.items.forEach(item -> item.itemStatus = OrderStatus.CANCELLED);
    order.updatedAt = Instant.now();
    if (order.table != null) {
      order.table.status = TableStatus.AVAILABLE;
      tables.save(order.table);
      events.tableChanged(order.table);
    }
    CafeOrder saved = orders.save(order);
    events.orderChanged(saved);
    return saved;
  }

  @Transactional
  public CafeOrder addItems(Long orderId, List<ItemRequest> items, CurrentUser principal) {
    CafeOrder order = get(orderId);
    requireOrderOwnerOrStaff(order, principal);
    if (order.status != OrderStatus.CONFIRMED || order.paymentStatus != PaymentStatus.PENDING
        || order.paymentMethod != PaymentMethod.CASH) {
      throw ApiException.conflict("Chỉ có thể gộp món khi đơn tiền mặt đang ở trạng thái Đã xác nhận, chưa bắt đầu pha. Vui lòng tạo đơn mới để thanh toán riêng.");
    }
    List<OrderItem> newItems = appendItems(order, items);
    recompute(order);
    // MỚI: gọi thêm món cũng là một lượt "Đặt hàng" — kiểm tra + trừ kho ngay, giống create().
    inventory.ensureAndDeduct(newItems, order.code);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  /** Dành cho khách quét QR tại bàn: chỉ bill tiền mặt CONFIRMED mới được gộp món. */
  @Transactional
  public CafeOrder addItemsToActiveTable(String tableCode, List<ItemRequest> items, CurrentUser principal) {
    if (tableCode == null || tableCode.isBlank()) {
      throw new IllegalArgumentException("Vui lòng nhập mã bàn để gọi thêm món");
    }
    DiningTable table = tables.findByCode(tableCode.trim())
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy bàn " + tableCode));
    CafeOrder order = orders.findFirstByTable_IdAndPaymentStatusAndPaymentMethodAndStatusInOrderByCreatedAtDesc(
        table.id, PaymentStatus.PENDING, PaymentMethod.CASH, List.of(OrderStatus.CONFIRMED))
        .orElseThrow(() -> ApiException.conflict("Đơn của bàn đã bắt đầu pha hoặc đã thanh toán. Món gọi thêm cần tạo đơn mới để chọn thanh toán riêng."));
    requireOrderOwnerOrStaff(order, principal);
    List<OrderItem> newItems = appendItems(order, items);
    recompute(order);
    inventory.ensureAndDeduct(newItems, order.code);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  private void requireOrderOwnerOrStaff(CafeOrder order, CurrentUser principal) {
    if (principal == null || principal.id() == null) throw ApiException.unauthorized("Vui lòng đăng nhập");
    boolean staff = java.util.Set.of("BARISTA", "CASHIER", "MANAGER", "OWNER").contains(principal.role());
    if (!staff && !principal.id().equals(order.customerId)) {
      throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Chỉ chủ đơn hoặc nhân viên được thêm món vào đơn này");
    }
  }

  private List<OrderItem> appendItems(CafeOrder order, List<ItemRequest> items) {
    if (items == null || items.isEmpty() || items.stream().anyMatch(i -> i == null
        || i.productId() == null || i.quantity() < 1)) {
      throw new IllegalArgumentException("Mỗi món phải có số lượng từ 1 trở lên");
    }
    // TỐI ƯU HIỆU NĂNG: trước đây mỗi dòng món gọi catalog.getProduct() RIÊNG LẺ — đơn có
    // N món là N lần round-trip HTTP tuần tự sang catalog-service, cộng dồn latency mạng
    // (đặc biệt chậm khi catalog-service đang "nguội" trên Render free tier). Gom lại
    // thành 1 lần gọi getProducts(...) theo danh sách id duy nhất. Sizes cũng được nhớ lại
    // (memoize) theo productId để món trùng lặp trong đơn không gọi lại catalog nhiều lần.
    List<Long> productIds = items.stream().map(ItemRequest::productId).distinct().toList();
    Map<Long, CatalogClient.ProductInfo> productsById = catalog.getProducts(productIds);
    Map<Long, List<CatalogClient.SizeInfo>> sizesByProduct = new HashMap<>();

    List<CatalogClient.ToppingInfo> allToppings = null;
    List<OrderItem> added = new java.util.ArrayList<>();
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
      item.sugar = reqItem.sugar();
      item.ice = reqItem.ice();
      item.note = reqItem.note();
      item.quantity = reqItem.quantity();
      item.unitPrice = unitPrice;
      item.lineTotal = unitPrice.multiply(BigDecimal.valueOf(reqItem.quantity()));
      item.itemStatus = order.status == OrderStatus.CREATED ? OrderStatus.CREATED : OrderStatus.CONFIRMED;
      order.items.add(item);
      added.add(item);
    }
    return added;
  }

  private void applyPromotion(CafeOrder order, String code) {
    BigDecimal subtotal = order.items.stream().map(i -> i.lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    CatalogClient.PromotionValidateResponse promo = catalog.validatePromotion(code, subtotal);
    order.promotionId = promo.promotionId();
    order.promotionCode = promo.code();
    order.promotionDescription = promo.description();
    order.promotionType = promo.type();
    order.promotionValue = promo.value();
    order.subtotal = subtotal;
    order.discount = promo.discount();
    order.total = promo.newTotal();
    catalog.markPromotionUsed(promo.promotionId());
  }

  private void recompute(CafeOrder order) {
    BigDecimal subtotal = order.items.stream().map(i -> i.lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    order.subtotal = subtotal;
    order.discount = BigDecimal.ZERO;
    if (order.promotionId != null) {
      if (order.promotionType == null || order.promotionValue == null) {
        // Compatibility for bills created before promotion snapshots were added.
        CatalogClient.PromotionPolicy policy = catalog.promotionPolicy(order.promotionId);
        if (policy == null) throw ApiException.conflict("Không thể tính lại ưu đãi của đơn. Vui lòng liên hệ quán");
        order.promotionType = policy.type();
        order.promotionValue = policy.value();
      }
      order.discount = "PERCENT".equals(order.promotionType)
          ? subtotal.multiply(order.promotionValue).divide(BigDecimal.valueOf(100), 0, java.math.RoundingMode.DOWN)
          : order.promotionValue;
      order.discount = order.discount.max(BigDecimal.ZERO).min(subtotal);
    }
    order.total = subtotal.subtract(order.discount).subtract(order.loyaltyDiscount).max(BigDecimal.ZERO);
  }

  @Transactional
  public CafeOrder transition(Long orderId, OrderStatus target, CurrentUser principal) {
    CafeOrder order = get(orderId);
    Role role = Role.valueOf(principal.role());

    // Pha chế vận hành theo từng món. Một bill cũ có thể đã được tạo trước khi
    // itemStatus xuất hiện, nên trạng thái tổng của bill có thể còn CONFIRMED dù
    // món đang ở PREPARING. Sử dụng trạng thái nguồn của thao tác thay vì chặn
    // theo order.status để nút "Hoàn thành" luôn xử lý đúng món đang pha.
    OrderStatus source = sourceStatusFor(target, order.status);
    Map<OrderStatus, Set<Role>> allowed = TRANSITIONS.get(source);
    if (allowed == null || !allowed.containsKey(target) || !allowed.get(target).contains(role)) {
      throw ApiException.conflict("Không thể chuyển đơn từ " + source + " sang " + target + " với vai trò " + role);
    }

    List<OrderItem> kitchenItems = order.items.stream()
        .filter(item -> item.itemStatus == source)
        .toList();
    // FIX ("Khách đã nhận hàng" ở thu ngân bị chặn dù đơn đang đúng READY): bước
    // READY -> SERVED là hành động Ở CẤP ĐƠN (thu ngân xác nhận khách đã nhận toàn bộ
    // đơn), khác với PREPARING/READY vốn xét theo itemStatus để hỗ trợ bàn nhiều vòng
    // gọi món. Đơn cũ (tạo trước khi itemStatus được theo dõi đầy đủ, hoặc dữ liệu
    // demo) có thể có itemStatus lệch với order.status nên không món nào khớp "READY"
    // dù đơn thật sự đang READY — trường hợp này dùng chính order.status làm nguồn sự
    // thật, coi toàn bộ món trong đơn là cần chuyển sang SERVED thay vì chặn.
    if (kitchenItems.isEmpty() && target == OrderStatus.SERVED && order.status == source) {
      kitchenItems = order.items;
    }
    if (kitchenItems.isEmpty() && target != OrderStatus.COMPLETED && target != OrderStatus.CANCELLED) {
      throw ApiException.conflict("Không có món nào cần chuyển trạng thái");
    }

    // MỚI: KHÔNG còn trừ kho ở đây nữa — từ giờ trừ kho xảy ra ngay lúc khách "Đặt
    // hàng"/gọi thêm món (xem appendItems()/create()/addItems()), nên tới lúc pha chế
    // bấm PREPARING thì nguyên liệu của các món này đã được giữ chỗ/trừ sẵn từ trước —
    // trừ lại ở đây sẽ bị trừ kho 2 LẦN cho cùng 1 món.

    // MỚI (bỏ bước "Đã phục vụ" thủ công cho đơn tại bàn): pha chế báo món xong (READY)
    // cho đơn DINE_IN thì coi như phục vụ luôn, không cần nhân viên bấm xác nhận riêng —
    // nhân viên đứng ngay khu pha chế/quầy nên bước xác nhận thủ công chỉ thừa thao tác.
    // Đơn mang về/giao hàng (TAKEAWAY/DELIVERY) vẫn giữ nguyên bước xác nhận thủ công vì
    // đó là mốc thực tế khách đã nhận hàng, hệ thống không thể tự biết được.
    OrderStatus effectiveTarget = target;
    if (target == OrderStatus.READY) {
      // MỚI: ghi lại thời điểm pha chế báo xong LẦN ĐẦU (không ghi đè nếu vì lý do gì đó
      // transition READY bị gọi lại) — dùng cho lịch sử "đã pha xong hôm nay" ở BaristaQueue,
      // vì đơn tại bàn sau đây có thể nhảy thẳng sang SERVED, không còn đứng ở READY nữa.
      if (order.readyAt == null) {
        order.readyAt = Instant.now();
      }
      if (order.orderType == OrderType.DINE_IN) {
        effectiveTarget = OrderStatus.SERVED;
      }
    }

    if (effectiveTarget == OrderStatus.SERVED && order.table != null) {
      order.table.status = order.paymentStatus == PaymentStatus.PAID ? TableStatus.OCCUPIED : TableStatus.PAYMENT_PENDING;
      tables.save(order.table);
      events.tableChanged(order.table);
    }
    if (target == OrderStatus.COMPLETED) {
      order.paymentStatus = PaymentStatus.PAID;
      // KHÁC bản gốc: KHÔNG gọi loyalty.earnFromOrder() đồng bộ ở đây — order-service chỉ
      // publish sự kiện (events.orderChanged() bên dưới), loyalty-service tự lắng nghe và
      // tích điểm bất đồng bộ. Xem ARCHITECTURE.md mục 2 & 3.2.
      if (order.table != null) {
        // Hoàn tất hóa đơn không kết thúc lượt ngồi của khách.
        order.table.status = TableStatus.OCCUPIED;
        tables.save(order.table);
        events.tableChanged(order.table);
      }
    }
    if (target == OrderStatus.CANCELLED) {
      // Hoàn kho khi hủy đơn: nguyên liệu đã bị trừ ngay lúc đặt hàng (xem create()/
      // appendItems()), không phải lúc pha chế — nên hoàn lại đúng bằng số đã trừ là an
      // toàn dù hủy từ CONFIRMED (chưa ai đụng vào) hay từ PREPARING (huỷ do bấm nhầm
      // "Bắt đầu pha chế", xem khai báo TRANSITIONS ở đầu file — hệ thống tin vào phán
      // đoán của người bấm rằng món CHƯA thực sự được pha).
      refundRedeemedPointsIfNeeded(order);
      inventory.refund(kitchenItems, order.code);
      if (order.table != null) {
        order.table.status = TableStatus.AVAILABLE;
        tables.save(order.table);
        events.tableChanged(order.table);
      }
    }

    order.status = effectiveTarget;
    OrderStatus appliedItemStatus = effectiveTarget;
    kitchenItems.forEach(item -> item.itemStatus = appliedItemStatus);
    orders.save(order);
    events.orderChanged(order);
    return order;
  }

  /** Hoàn điểm đã dùng một lần duy nhất khi đơn chưa hoàn tất bị hủy. */
  private void refundRedeemedPointsIfNeeded(CafeOrder order) {
    if (order.customerId == null || order.loyaltyPointsUsed <= 0 || order.id == null) return;
    loyalty.refundRedeemedPoints(order.customerId, order.loyaltyPointsUsed, order.id);
  }

  private OrderStatus sourceStatusFor(OrderStatus target, OrderStatus orderStatus) {
    return switch (target) {
      case CONFIRMED -> OrderStatus.CREATED;
      case PREPARING -> OrderStatus.CONFIRMED;
      case READY -> OrderStatus.PREPARING;
      case SERVED -> OrderStatus.READY;
      default -> orderStatus;
    };
  }

  public CafeOrder get(Long id) {
    return orders.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy đơn hàng"));
  }

  public List<CafeOrder> all() {
    // Hàng vận hành phải ưu tiên đơn mới nhất. Nếu để thứ tự mặc định của DB, đơn vừa tạo
    // bị đẩy xuống cuối vùng cuộn, khiến nhân viên tưởng rằng đơn chưa được đồng bộ.
    return orders.findAll().stream()
        .sorted(java.util.Comparator.comparing((CafeOrder order) -> order.createdAt).reversed())
        .toList();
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
