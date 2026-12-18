import { Banknote, Check, CreditCard, Gift, LoaderCircle, MapPin, Star, Tag, X} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { discountForPoints, formatVnd, ORDER_TYPE_LABEL, POINTS_PER_DISCOUNT_UNIT, pointsForOrderTotal } from '../../lib/format';
import OrderFlowSteps from '../../components/OrderFlowSteps';
import '../../components/order-flow-steps.css';
import './checkout-payment.css';
import './loyalty-checkout-feedback.css';
import { useLanguage } from '../../lib/useLanguage';
import { localizePreference, localizeProductName, localizeToppingName } from '../../lib/productCopy';
import { FloorPlan } from './TableReservation';
import { useRealtime } from '../../lib/ws';

const ORDER_TYPES = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];
const WELCOME_POINTS = 50;
const VIETNAM_PHONE_PATTERN = /^(?:\+84|0)(?:3|5|7|8|9)\d{8}$/;
const normalizePhone = (value = '') => value.trim().replace(/[\s.-]/g, '');

// Backend trả lỗi kỹ thuật kiểu "Không đủ nguyên liệu để pha chế: Cà phê thiếu 0.86 kg
// (cần 2.27 kg, còn 1.41 kg)" — đúng và chi tiết cho quản trị, nhưng không phù hợp để
// khách hàng đọc (lộ số liệu tồn kho nội bộ theo kg/L). Ở màn hình khách, đổi sang
// thông báo theo "còn đủ pha mấy phần" cho đúng món khách đang đặt, dựa trên
// /inventory/max-sellable-quantities (API công khai) — không đụng đến màn hình quản trị.
const INVENTORY_SHORTAGE_PREFIX = 'Không đủ nguyên liệu để pha chế';

async function friendlyStockShortageMessage(items) {
  try {
    // MỚI: trước đây chỉ gọi max-sellable-quantities (tính theo công thức món chính) nên
    // khi thiếu hàng do TOPPING (VD "Kem lạnh" hết nguyên liệu riêng), hàm này không phát
    // hiện ra gì (món chính vẫn đủ) -> short.length === 0 -> trả null -> Checkout.jsx rơi
    // về thông báo chung chung không nói rõ món/topping nào, còn bao nhiêu. Gọi thêm
    // max-sellable-toppings (song song) để bắt đúng cả trường hợp này.
    const [maxMap, toppingMaxMap] = await Promise.all([
      api.get('/inventory/max-sellable-quantities'),
      api.get('/inventory/max-sellable-toppings'),
    ]);
    const totals = new Map();
    const toppingTotals = new Map();
    items.forEach((item) => {
      const prev = totals.get(item.productId) || { name: item.name, qty: 0 };
      prev.qty += item.quantity;
      totals.set(item.productId, prev);
      (item.toppings || []).forEach((topping) => {
        const key = String(topping).trim().toLowerCase();
        if (!key) return;
        const prevTopping = toppingTotals.get(key) || { label: topping, qty: 0 };
        prevTopping.qty += item.quantity;
        toppingTotals.set(key, prevTopping);
      });
    });
    const short = [];
    totals.forEach(({ name, qty }, productId) => {
      const hasMax = maxMap && Object.prototype.hasOwnProperty.call(maxMap, productId);
      const max = hasMax ? Number(maxMap[productId]) : null;
      if (max == null || !Number.isFinite(max) || qty <= max) return;
      short.push(max === 0 ? `${name} hiện đã hết hàng` : `${name} hiện chỉ còn đủ phục vụ ${max} phần (bạn đang đặt ${qty})`);
    });
    toppingTotals.forEach(({ label, qty }, key) => {
      const hasMax = toppingMaxMap && Object.prototype.hasOwnProperty.call(toppingMaxMap, key);
      const max = hasMax ? Number(toppingMaxMap[key]) : null;
      if (max == null || !Number.isFinite(max) || qty <= max) return;
      short.push(max === 0
        ? `Topping "${label}" hiện đã hết hàng`
        : `Topping "${label}" hiện chỉ còn đủ phục vụ ${max} phần (bạn đang chọn cho ${qty} phần)`);
    });
    if (short.length === 0) return null;
    return `Không đủ hàng cho: ${short.join('; ')}. Vui lòng giảm số lượng hoặc bỏ bớt món rồi thử lại.`;
  } catch {
    return null;
  }
}
export default function Checkout() {
  const { items, subtotal, tableCode, setTableCode, fulfillment, setFulfillment, clear, restoreItems } = useCart();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const english = useLanguage() === 'en';

  const { orderType, customerName, customerPhone, deliveryAddress, selectedAddressId } = fulfillment;
  const [locatingDelivery, setLocatingDelivery] = useState(false);

  const useCurrentDeliveryLocation = () => {
    if (!navigator.geolocation) {
      push('Thiết bị này không hỗ trợ định vị. Bạn có thể nhập địa chỉ thủ công.', 'error');
      return;
    }
    setLocatingDelivery(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}`, { headers: { Accept: 'application/json' } });
        const data = await response.json();
        const address = data?.display_name || `Vị trí hiện tại: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
        setFulfillment({ deliveryAddress: address });
        push('Đã cập nhật địa chỉ từ vị trí hiện tại.', 'success');
      } catch {
        setFulfillment({ deliveryAddress: `Vị trí hiện tại: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}` });
        push('Đã lưu tọa độ hiện tại. Bạn có thể bổ sung số nhà nếu cần.', 'info');
      } finally { setLocatingDelivery(false); }
    }, () => {
      setLocatingDelivery(false);
      push('Không thể lấy vị trí. Hãy cho phép quyền vị trí trên trình duyệt hoặc nhập địa chỉ thủ công.', 'error');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };

  // Đồng bộ với Sổ địa chỉ (trang Tài khoản): tải danh sách địa chỉ đã lưu, tự chọn địa chỉ
  // MẶC ĐỊNH cho khách ngay khi vào các bước cần tên/SĐT/địa chỉ (Mang về, Giao hàng) —
  // tránh tình trạng ô nhập vẫn giữ dữ liệu cũ đã gõ tay từ trước, khác với địa chỉ mặc định
  // thật đang hiển thị trong Sổ địa chỉ. Khách bấm chọn địa chỉ khác hoặc tự sửa tay thì tôn
  // trọng lựa chọn đó cho đơn hiện tại, không tự ghi đè lại nữa.
  const [savedAddresses, setSavedAddresses] = useState([]);
  const applyAddress = (addr) => setFulfillment({
    selectedAddressId: addr.id,
    customerName: addr.recipientName,
    customerPhone: addr.phone,
    deliveryAddress: addr.addressLine,
  });
  useEffect(() => {
    if (orderType === 'DINE_IN' || !user) return;
    let active = true;
    api.get('/auth/addresses').then((list) => {
      if (!active) return;
      const savedList = list || [];
      setSavedAddresses(savedList);
      if (!selectedAddressId) {
        const def = savedList.find((a) => a.isDefault) || savedList[0];
        if (def) applyAddress(def);
      }
    }).catch(() => active && setSavedAddresses([]));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderType, user?.id]);

  const [tableInput, setTableInput] = useState(tableCode || '');
  const [showTableMap, setShowTableMap] = useState(false);
  const [mapTables, setMapTables] = useState([]);
  const [mapFloor, setMapFloor] = useState(1);
  const [mapStatus, setMapStatus] = useState('idle');
  const loadTableMap = async (refresh = false) => {
    if (!refresh) setMapStatus('loading');
    try {
      const [list, schedule] = await Promise.all([api.get('/tables/available'), api.get('/reservations/table-schedule')]);
      const now = Date.now();
      setMapTables((Array.isArray(list) ? list : []).map(table => {
        const slots = schedule.filter(slot => slot.tableId === table.id);
        const current = slots.find(slot => new Date(slot.startTime + '+07:00').getTime() <= now && new Date(slot.endTime + '+07:00').getTime() > now);
        return { ...table, displayStatus: table.status === 'AVAILABLE' && current ? 'RESERVED' : table.status, nextBooking: slots.find(slot => new Date(slot.startTime + '+07:00').getTime() > now) };
      }));
      if (!refresh) setMapFloor(Number(tableInfo?.floor || list?.[0]?.floor || 1));
      setMapStatus('ready');
    } catch {
      setMapStatus('error');
    }
  };
  useRealtime(showTableMap ? '/topic/tables' : null, () => loadTableMap(true));
  useEffect(() => {
    if (!showTableMap) return undefined;
    const timer = window.setInterval(() => loadTableMap(true), 10000);
    return () => window.clearInterval(timer);
  }, [showTableMap]);
  const [tableInfo, setTableInfo] = useState(null);
  const [activeTableOrder, setActiveTableOrder] = useState(null);
  const [tableError, setTableError] = useState('');
  const [tableVerification, setTableVerification] = useState(false);
  const [verifiedTableCode, setVerifiedTableCode] = useState(null);
  // Khách đã có bàn xác định (quét QR tại bàn hoặc đã có lịch đặt bàn đang hiệu lực) thì
  // không cần tự gõ lại/bấm "Xác nhận" mã bàn nữa — ô nhập chỉ hiện khi CHƯA có bàn nào được
  // xác nhận, hoặc khi khách chủ động bấm "Đổi mã bàn" (ví dụ ngồi nhầm bàn với bảng tên).
  const [showTableInput, setShowTableInput] = useState(false);
  // Bàn được tự tra lại mỗi khi mã bàn trong giỏ đổi (kể cả tự động lúc vào trang), CỘNG với
  // khách có thể bấm "Xác nhận" tay ngay sau đó — hai lượt tra cứu cùng mã bàn chạy chồng lên
  // nhau. Trước đây kết quả lượt nào về SAU sẽ thắng, nên có lúc lượt cũ báo lỗi "Không tìm
  // thấy bàn" lại đè lên kết quả đúng của lượt mới, hiện cả hai dòng mâu thuẫn nhau cùng lúc.
  // Đếm số thứ tự lượt tra cứu để chỉ áp dụng kết quả của lượt MỚI NHẤT.
  const tableLookupSeq = useRef(0);
  const tableInputRef = useRef(null);
  const phoneInputRef = useRef(null);
  const deliveryAddressRef = useRef(null);
  const [note, setNote] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoPreview, setPromoPreview] = useState(null);
  const [promoError, setPromoError] = useState('');
  const [loyaltyBalance, setLoyaltyBalance] = useState(null);
  const [loyaltyStatus, setLoyaltyStatus] = useState('idle');
  const [loyaltyReload, setLoyaltyReload] = useState(0);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [pendingGatewayPayment, setPendingGatewayPayment] = useState(null);
  const [orderServiceStatus, setOrderServiceStatus] = useState('warming');
  const pendingPaymentStorageKey = `namthang.pending-online-payment.${user?.id || 'guest'}`;

  const rememberPendingOnlineCart = (order) => {
    try {
      const storage = user?.id ? localStorage : sessionStorage;
      storage.setItem(pendingPaymentStorageKey, JSON.stringify({ orderCode: order.code, items, fulfillment }));
    } catch {
      // Thanh toán vẫn phải tiếp tục được nếu trình duyệt chặn storage riêng tư.
    }
  };

  const cancelUnpaidOnlineOrder = async (order) => {
    if (!user?.id) return;
    try {
      await api.post(`/orders/${order.id}/cancel-unpaid-online`);
    } catch {
      // Job phía server vẫn tự hủy sau 15 phút nếu trình duyệt mất kết nối ở đây.
    }
  };

  useEffect(() => {
    if (!user?.id) return undefined;
    let snapshot;
    try { snapshot = JSON.parse(localStorage.getItem(pendingPaymentStorageKey) || 'null'); } catch { snapshot = null; }
    if (!snapshot?.orderCode || !Array.isArray(snapshot.items)) return undefined;
    let active = true;
    api.get(`/orders/track/${encodeURIComponent(snapshot.orderCode)}`).then((order) => {
      if (!active) return;
      if (order.paymentStatus === 'PAID') localStorage.removeItem(pendingPaymentStorageKey);
      if (order.status === 'CANCELLED') {
        restoreItems(snapshot.items);
        setFulfillment(snapshot.fulfillment || {});
        localStorage.removeItem(pendingPaymentStorageKey);
        push('Thanh toán online chưa hoàn tất, các món đã được trả về giỏ hàng.', 'info');
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [pendingPaymentStorageKey, push, restoreItems, setFulfillment, user?.id]);

  useEffect(() => {
    let active = true;
    // Catalog is warmed in the background because it is needed by order-service
    // when an order is submitted. Its slow cold start must not be presented as
    // an unavailable order-service or prevent the customer from trying again.
    api.warmCatalogService().catch(() => {});
    api.warmPaymentService().catch(() => {});
    api.warmOrderService()
      .then(() => active && setOrderServiceStatus('ready'))
      .catch(() => active && setOrderServiceStatus('unavailable'));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) {
      setLoyaltyBalance(null);
      setRedeemPoints(0);
      setLoyaltyStatus('idle');
      return undefined;
    }
    // Hiển thị quà chào mừng ngay từ đầu thay vì để khối này trống hoặc báo lỗi khi
    // service vừa thức dậy. Số dư thật sẽ ghi đè ngay khi API phản hồi.
    setLoyaltyBalance({ points: WELCOME_POINTS });
    setLoyaltyStatus('fallback');
    // Điểm thưởng không được làm khách chờ mãi khi loyalty-service đang ngủ, chưa deploy
    // hoặc Vercel chưa có VITE_LOYALTY_API_URL. Request có thể vẫn hoàn tất sau đó, nhưng
    // sau 8 giây giao diện phải cho khách biết rõ và cho phép thử lại.
    const useWelcomeFallback = () => {
      if (!active) return;
      // Không để khối điểm hiển thị lỗi thô khi loyalty-service đang được Render đánh thức.
      // 50 điểm này là quà chào mừng thật do loyalty-service tạo một lần; trong lúc chờ
      // đồng bộ, khách nhìn thấy quyền lợi nhưng chưa thể dùng điểm để giảm giá.
      setLoyaltyBalance({ points: WELCOME_POINTS });
      setLoyaltyStatus('fallback');
    };
    const loadingTimeout = window.setTimeout(useWelcomeFallback, 8000);
    api.get('/loyalty/me')
      .then((balance) => {
        if (!active) return;
        setLoyaltyBalance(balance);
        setLoyaltyStatus('ready');
      })
      .catch(useWelcomeFallback)
      .finally(() => window.clearTimeout(loadingTimeout));
    return () => { active = false; window.clearTimeout(loadingTimeout); };
  }, [user, loyaltyReload]);

  const lookupTable = async (code) => {
    const requestId = ++tableLookupSeq.current;
    setTableError('');
    setTableInfo(null);
    setActiveTableOrder(null);
    setVerifiedTableCode(null);
    if (!code?.trim()) {
      setTableError('Vui lòng nhập mã bàn rồi bấm Xác nhận.');
      setTableVerification(false);
      return;
    }
    setTableVerification(true);
    const normalizedCode = code.trim().toUpperCase();
    try {
      // Không tự tạo T01–T36 ở trình duyệt: chỉ bàn do order-service trả về mới được
      // dùng để tạo đơn, nhờ đó menu/checkout/đặt bàn luôn dùng cùng một dữ liệu.
      const table = await api.get(`/tables/lookup/${encodeURIComponent(normalizedCode)}`);
      if (tableLookupSeq.current !== requestId) return; // đã có lượt tra cứu mới hơn, bỏ kết quả cũ
      setTableInfo(table);
      setTableCode(table.code);
      setVerifiedTableCode(table.code);
      try {
        const session = await api.get(`/tables/${encodeURIComponent(table.code)}/active-order`);
        if (tableLookupSeq.current !== requestId) return;
        if (session.active) {
          // Đơn VNPay còn chờ thanh toán phải được giữ nguyên để tránh cộng món nhầm vào bill online dang dở.
          if (session.paymentMethod === 'VNPAY') {
            setTableError(`Bàn ${table.name} đang có đơn #${session.orderCode} chờ thanh toán online. Vui lòng hoàn tất hoặc hủy giao dịch trước khi gọi thêm món.`);
            return;
          }
          setActiveTableOrder(session);
          setPromoPreview(null);
          setPromoError('');
          setRedeemPoints(0);
        }
      } catch {
        if (tableLookupSeq.current !== requestId) return;
        // Không thể biết bàn có bill mở hay không thì không được giả định là đơn mới,
        // vì có thể tạo nhầm bill thứ hai cho cùng một bàn.
        setTableError('Chưa kiểm tra được hóa đơn đang mở của bàn. Vui lòng thử lại.');
      }
    } catch (lookupError) {
      if (tableLookupSeq.current !== requestId) return;
      setTableError(lookupError.message || 'Không tìm thấy hoặc không tải được thông tin bàn');
    } finally {
      if (tableLookupSeq.current === requestId) setTableVerification(false);
    }
  };

  // A table selected during this visit is already stored in the cart session.
  // Restore it automatically when the customer returns to order more items.
  useEffect(() => {
    if (orderType === 'DINE_IN' && tableCode && tableCode !== verifiedTableCode) {
      setTableInput(tableCode);
      lookupTable(tableCode);
    }
  }, [orderType, tableCode, verifiedTableCode]); // lookupTable only uses current state setters

  const applyPromo = async () => {
    setPromoError('');
    setPromoPreview(null);
    setRedeemPoints(0);
    if (!promoCode.trim()) return;
    try {
      // Catalog là nguồn sự thật của mã khuyến mãi. Không tự giữ mã demo ở frontend,
      // vì nếu quản lý đã tắt/đổi mã thì số tiền xem trước phải khớp tuyệt đối với đơn.
      const preview = await api.get(`/promotions/lookup/${encodeURIComponent(promoCode.trim().toUpperCase())}`, { subtotal });
      setPromoPreview(preview);
    } catch (err) {
      setPromoError(err.message || 'Mã khuyến mãi không hợp lệ');
    }
  };

  const openVnPay = async (order) => {
    // Nếu Render vừa đánh thức payment-service, đợi endpoint nhẹ hoàn tất rồi mới tạo
    // URL VNPay. Nhờ vậy lần bấm đầu tiên không tạo một đơn chờ thanh toán vô ích.
    await api.warmPaymentService();
    const { paymentUrl } = await api.post(`/payments/vnpay/create/${order.id}`);
    if (!paymentUrl) throw new Error('VNPay chưa trả về đường dẫn thanh toán');
    setPendingGatewayPayment(null);
    rememberPendingOnlineCart(order);
    clear();
    // Không giữ Checkout trong lịch sử trình duyệt: nếu khách đóng/quay lại từ VNPay,
    // Safari sẽ không khôi phục state "đơn chờ thanh toán" rồi tự hiện lại cổng cũ.
    // VNPay vẫn đưa khách về /vnpay-return để báo kết quả giao dịch.
    window.location.replace(paymentUrl);
  };

  const showValidationError = (message, fieldRef) => {
    setError(message);
    push(message, 'error');
    if (fieldRef) {
      window.requestAnimationFrame(() => {
        fieldRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        fieldRef.current?.focus({ preventScroll: true });
      });
    }
  };

  const submit = async () => {
    if (submitting) return;
    setError('');

    // Do not create duplicate orders after a payment gateway fails to initialize.
    // The confirmation button retries exactly the existing unpaid order instead.
    if (pendingGatewayPayment) {
      setSubmitting(true);
      try {
        await openVnPay(pendingGatewayPayment.order);
      } catch (payErr) {
        await cancelUnpaidOnlineOrder(pendingGatewayPayment.order);
        setPendingGatewayPayment(null);
        setError(`Không thể kết nối VNPay${payErr?.message ? ` (${payErr.message})` : ''}; đơn chưa thanh toán đã được hủy. Các món vẫn ở trong giỏ hàng để bạn thử lại.`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (items.length === 0) {
      showValidationError('Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt hàng.');
      return;
    }

    if (orderType === 'DINE_IN' && tableBillPending) {
      showValidationError('Đang kiểm tra bàn và hóa đơn. Vui lòng chờ trong giây lát rồi thử lại.');
      return;
    }
    if (orderType === 'DINE_IN' && (!tableInfo || tableError || (showTableInput && tableInput.trim().toUpperCase() !== verifiedTableCode))) {
      const message = tableError || (tableInput.trim()
        ? 'Vui lòng bấm Xác nhận mã bàn hợp lệ trước khi đặt món.'
        : 'Vui lòng nhập mã bàn rồi bấm Xác nhận trước khi đặt món.');
      setTableError(message);
      setShowTableInput(true);
      showValidationError(message, tableInputRef);
      return;
    }
    const normalizedPhone = normalizePhone(customerPhone);
    if (orderType !== 'DINE_IN' && !normalizedPhone) {
      showValidationError('Vui lòng nhập số điện thoại liên hệ.', phoneInputRef);
      return;
    }
    if (orderType !== 'DINE_IN' && !VIETNAM_PHONE_PATTERN.test(normalizedPhone)) {
      showValidationError('Nhập số điện thoại Việt Nam hợp lệ, ví dụ 0901234567.', phoneInputRef);
      return;
    }
    if (orderType === 'DELIVERY' && !deliveryAddress?.trim()) {
      showValidationError('Vui lòng nhập địa chỉ giao hàng.', deliveryAddressRef);
      return;
    }
    if (orderServiceStatus === 'warming') {
      showValidationError('Đang kết nối máy chủ đặt món. Vui lòng chờ trong giây lát rồi thử lại.');
      return;
    }
    setSubmitting(true);
    try {
      if (orderType === 'DINE_IN' && activeTableOrder) {
        const order = await api.post('/orders/add-items-to-table', {
          tableCode: tableInfo.code,
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, size: i.size, toppings: i.toppings, sugar: i.sugar, ice: i.ice, note: i.note })),
        });
        clear();
        push(`Đã thêm ${items.reduce((sum, item) => sum + item.quantity, 0)} món vào đơn #${order.code} của ${tableInfo.name}.`, 'success');
        navigate(`/don-hang/${order.code}`);
        return;
      }

      const orderPayload = {
        orderType,
        tableCode: orderType === 'DINE_IN' ? tableInfo.code : undefined,
        customerName: orderType !== 'DINE_IN' ? customerName || undefined : undefined,
        customerPhone: orderType !== 'DINE_IN' ? normalizedPhone : undefined,
        deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress : undefined,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, size: i.size, toppings: i.toppings, sugar: i.sugar, ice: i.ice, note: i.note })),
        promotionCode: promoPreview ? promoCode.trim() : undefined,
        note: note || undefined,
        paymentMethod,
        redeemPoints: redeemPoints > 0 ? redeemPoints : undefined,
      };
      let order;
      try {
        order = await api.post('/orders', orderPayload);
        // Trường hợp dùng điểm, loyalty-service đã trừ điểm cùng lúc tạo đơn.
        // Báo cho header lấy lại số dư thật thay vì hiển thị bản cache cũ.
        if (redeemPoints > 0) window.dispatchEvent(new Event('namthang-loyalty-change'));
      } catch (createError) {
        // Bàn đã có khách không được tạo một bill thứ hai. Món gọi thêm được tự
        // gộp vào bill đang mở của đúng bàn, nên khách vẫn gọi thêm bình thường.
        if (orderType !== 'DINE_IN' || createError.status !== 409) throw createError;
        order = await api.post('/orders/add-items-to-table', {
          tableCode: tableInfo.code,
          items: orderPayload.items,
        });
        clear();
        push(`Đã thêm ${items.reduce((sum, item) => sum + item.quantity, 0)} món vào đơn #${order.code} của ${tableInfo.name}.`, 'success');
        navigate(`/don-hang/${order.code}`);
        return;
      }

      if (paymentMethod === 'VNPAY') {
        try {
          await openVnPay(order);
          return;
        } catch (payErr) {
          await cancelUnpaidOnlineOrder(order);
          // Hiện đúng lý do backend trả về (vd. chưa cấu hình VNPay) để biết cần sửa gì.
          setError(`Không thể mở VNPay${payErr?.message ? `: ${payErr.message}` : ''}. Đơn chưa thanh toán đã được hủy; các món vẫn ở trong giỏ để bạn thử lại.`);
          return;
        }
      }

      clear();
      push('Đặt món thành công! Đang theo dõi đơn của bạn...', 'success');
      navigate(`/don-hang/${order.code}`);
    } catch (err) {
      if (typeof err.message === 'string' && err.message.startsWith(INVENTORY_SHORTAGE_PREFIX)) {
        const friendly = await friendlyStockShortageMessage(items);
        setError(friendly || 'Một số món trong đơn hiện không đủ nguyên liệu để pha chế. Vui lòng giảm số lượng hoặc thử lại sau.');
      } else {
        setError(err.message || 'Đặt món thất bại, vui lòng thử lại');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const subtotalAfterPromo = Math.max(0, subtotal - (promoPreview?.discount || 0));
  // Điểm thành viên chỉ được giảm tối đa 50% giá trị cần thanh toán sau khuyến mãi.
  // Làm tròn theo nấc 100 điểm để khớp chính sách 100 điểm = 10.000đ.
  const maxRedeemablePoints = loyaltyBalance
    ? Math.min(loyaltyBalance.points, Math.floor((subtotalAfterPromo * 0.5) / 10_000) * POINTS_PER_DISCOUNT_UNIT)
    : 0;
  const loyaltyDiscount = redeemPoints > 0 ? Math.min(subtotalAfterPromo, discountForPoints(redeemPoints)) : 0;
  const total = subtotalAfterPromo - loyaltyDiscount;
  const canRedeemPoints = Boolean(user && loyaltyStatus === 'ready' && loyaltyBalance && !activeTableOrder && maxRedeemablePoints >= POINTS_PER_DISCOUNT_UNIT);
  const redeemablePointOptions = Array.from(
    { length: Math.floor(maxRedeemablePoints / POINTS_PER_DISCOUNT_UNIT) },
    (_, index) => (index + 1) * POINTS_PER_DISCOUNT_UNIT,
  );
  const tableBillPending = orderType === 'DINE_IN' && Boolean(tableCode) && !tableError && (tableVerification || tableCode !== verifiedTableCode);

  const selectReward = (points) => {
    if (points > maxRedeemablePoints) return;
    setRedeemPoints((current) => current === points ? 0 : points);
  };

  // An toàn hai lớp: giỏ hàng của khách chưa đăng ký luôn trống vì Thực đơn đã chặn thêm
  // món, nhưng nếu khách vào thẳng /thanh-toan bằng URL thì vẫn nên thấy lời mời đăng ký
  // rõ ràng thay vì một trang thanh toán trống khó hiểu.
  if (!user) {
    return (
      <section className="reservation-login-required">
        <span>ĐẶT MÓN THÀNH VIÊN</span>
        <h1>Đăng ký để đặt món</h1>
        <p>Đặt món chỉ dành cho khách có tài khoản, để bạn theo dõi đơn, lưu địa chỉ giao hàng và tích điểm mỗi lần ghé quán.</p>
        <button className="btn dark" onClick={() => navigate('/dang-ky', { state: { from: { pathname: '/thanh-toan' } } })}>Đăng ký để tiếp tục</button>
      </section>
    );
  }

  return (
    <div className="menu-layout checkout-page">
      <div>
        <OrderFlowSteps current="checkout" />
        <div className="section-head">
          <h2>Xác nhận đặt món</h2>
        </div>

        <div className="panel">
          <h2>Hình thức nhận hàng</h2>
          <div className="order-type-picker">
            {ORDER_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={orderType === t ? 'selected' : ''}
                onClick={() => setFulfillment({ orderType: t })}
              >
                {ORDER_TYPE_LABEL[t]}
              </button>
            ))}
          </div>

          {orderType === 'DINE_IN' && (
            <div className="field" style={{ marginTop: 14 }}>
              {tableInfo && !tableError && !showTableInput ? (
                // Bàn đã được xác định tự động (QR tại bàn hoặc lịch đặt bàn đang hiệu lực) —
                // hệ thống đã biết bàn của khách nên không bắt gõ lại/bấm xác nhận thủ công nữa.
                <div className="table-confirmed-card">
                  <p className="ok">
                    {activeTableOrder
                      ? `${tableInfo.name} đang có đơn #${activeTableOrder.orderCode} chưa thanh toán — món bạn chọn sẽ được cộng vào đơn này.`
                      : `Bàn của bạn: ${tableInfo.name} (${tableInfo.status === 'AVAILABLE' ? 'còn trống' : 'đang có khách'})`}
                  </p>
                  <button
                    type="button"
                    className="link-btn table-change-link"
                    onClick={() => { setTableInput(tableInfo.code); setShowTableInput(true); }}
                  >
                    Không đúng bàn này? Đổi mã bàn
                  </button>
                </div>
              ) : (
                <>
                  <label>Mã bàn (xem trên bàn hoặc mã QR)</label>
                  <div className="checkout-table-code-row">
                    <span className="clearable-wrap checkout-table-code-input"><input ref={tableInputRef} value={tableInput} onChange={(e) => setTableInput(e.target.value.toUpperCase())} placeholder="VD: T01" aria-invalid={Boolean(tableError)} aria-describedby={tableError ? 'checkout-table-error' : undefined} />{tableInput && (
  <button type="button" className="input-clear-btn" onClick={() => { setTableInput(''); tableInputRef.current?.focus(); }} aria-label="Xóa mã bàn">
    <X size={13} />
  </button>
)}</span>
                    <button type="button" className="btn dark" onClick={() => { lookupTable(tableInput); setShowTableInput(false); }}>
                      Xác nhận
                    </button>
                  </div>
                  {tableError && <p id="checkout-table-error" className="warning" role="alert">{tableError}</p>}
                </>
              )}

            </div>
          )}

          {orderType === 'DINE_IN' && <div className="checkout-table-map-section">
            <button type="button" className="link-btn checkout-table-map-toggle" aria-expanded={showTableMap} aria-controls="checkout-table-map" onClick={() => {
              setShowTableMap(!showTableMap);
              if (!showTableMap) loadTableMap();
            }}><MapPin size={15} />{showTableMap ? 'Ẩn sơ đồ bàn' : 'Xem sơ đồ bàn'}</button>
            {showTableMap && <div id="checkout-table-map" className="checkout-table-map">
              {mapStatus === 'loading' && <p role="status">Đang tải sơ đồ bàn…</p>}
              {mapStatus === 'error' && <div role="alert"><p>Chưa tải được sơ đồ bàn.</p><button type="button" className="btn soft" onClick={loadTableMap}>Thử lại</button></div>}
              {mapStatus === 'ready' && <>
                <nav className="checkout-map-floors" aria-label="Chọn tầng">{[...new Set(mapTables.map(table => Number(table.floor || 1)))].sort((a,b) => a-b).map(floor => <button type="button" key={floor} aria-pressed={mapFloor === floor} className={mapFloor === floor ? 'selected' : ''} onClick={() => setMapFloor(floor)}>Tầng {floor}</button>)}</nav>
                <FloorPlan floor={mapFloor} tables={mapTables.filter(table => Number(table.floor || 1) === mapFloor)} selectedId={tableInfo?.id} candidateIds={new Set(mapTables.filter(table => table.status === 'AVAILABLE').map(table => table.id))} currentOrderTableCode={tableInfo?.code} canSelect={false} liveStatus />
                <div className="checkout-map-legend">{[['AVAILABLE','Trống'],['OCCUPIED','Đang có khách'],['RESERVED','Đã giữ bàn'],['PAYMENT_PENDING','Chờ thanh toán'],['CLEANING','Đang dọn'],['UNAVAILABLE','Tạm ngưng']].map(([status,label]) => <span key={status}><i className={`legend-${status}`} />{label}</span>)}</div>
                {mapTables.filter(table => Number(table.floor || 1) === mapFloor && table.nextBooking).map(table => <small key={table.id}>{table.code}: có lịch đặt {table.nextBooking.startTime.slice(8,10)}/{table.nextBooking.startTime.slice(5,7)} · {table.nextBooking.startTime.slice(11,16)}–{table.nextBooking.endTime.slice(11,16)}</small>)}
                <small>Trạng thái hiện tại tự cập nhật. Bàn có lịch đặt ở giờ khác vẫn hiển thị trạng thái sử dụng hiện tại.</small>
                <small>Tra mã trên sơ đồ, sau đó nhập mã bàn bạn đang ngồi và bấm Xác nhận.</small>
              </>}
            </div>}
          </div>}

          {orderType !== 'DINE_IN' && savedAddresses.length > 0 && (
            <div className="field saved-address-field" style={{ marginTop: 14 }}>
              <label><MapPin size={14} /> Địa chỉ đã lưu</label>
              <div className="saved-address-list">
                {savedAddresses.map((addr) => (
                  <button
                    type="button"
                    key={addr.id}
                    className={`saved-address-pill${selectedAddressId === addr.id ? ' selected' : ''}`}
                    onClick={() => applyAddress(addr)}
                  >
                    {addr.isDefault && <Star size={12} />}
                    <b>{addr.label || 'Địa chỉ'}</b>
                    <span>{addr.recipientName} · {addr.phone}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {orderType !== 'DINE_IN' && (
            <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
              <div className="field">
                <label>Tên người nhận (tuỳ chọn)</label>
                <span className="clearable-wrap"><input value={customerName} onChange={(e) => setFulfillment({ customerName: e.target.value })} placeholder="VD: Anh Tuấn" />{customerName && (
  <button type="button" className="input-clear-btn" onClick={() => setFulfillment({ customerName: '' })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
              </div>
              <div className="field">
                <label>Số điện thoại liên hệ</label>
                <span className="clearable-wrap"><input ref={phoneInputRef} type="tel" inputMode="tel" maxLength="12" value={customerPhone} onChange={(e) => setFulfillment({ customerPhone: e.target.value })} placeholder="VD: 0901234567" pattern="(?:\\+84|0)(?:3|5|7|8|9)[0-9]{8}" aria-invalid={Boolean(customerPhone && !VIETNAM_PHONE_PATTERN.test(normalizePhone(customerPhone)))} />{customerPhone && (
  <button type="button" className="input-clear-btn" onClick={() => setFulfillment({ customerPhone: '' })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
              </div>
              {orderType === 'DELIVERY' && (
                <div className="field">
                  <label>Địa chỉ giao hàng</label>
                  <textarea
                    ref={deliveryAddressRef}
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setFulfillment({ deliveryAddress: e.target.value })}
                    placeholder={english ? 'House number, street, ward/commune...' : 'Số nhà, đường, phường/xã...'}
                  />
                  <button type="button" className="btn soft" onClick={useCurrentDeliveryLocation} disabled={locatingDelivery}><MapPin size={14} /> {locatingDelivery ? 'Đang lấy vị trí...' : 'Dùng vị trí hiện tại'}</button>
                </div>
              )}
              {orderType === 'TAKEAWAY' && (
                <p className="muted">Quán sẽ chuẩn bị món và báo bạn khi sẵn sàng để đến lấy tại quầy.</p>
              )}
              {orderType === 'DELIVERY' && (
                <p className="muted">Nhân viên quán sẽ giao tận nơi theo địa chỉ bạn nhập ở trên.</p>
              )}
            </div>
          )}

          <div className="field" style={{ marginTop: 14 }}>
            <label>{english ? 'Note for the café (optional)' : 'Ghi chú cho quán (tuỳ chọn)'}</label>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={english ? 'E.g. less ice, serve at the table when ready...' : 'VD: ít đá, giao ra bàn ngay khi xong...'} />
          </div>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <h2>Món đã chọn</h2>
          {items.map((i) => (
            <div className="row" key={i.key}>
              <div className="grow">
                <b>{localizeProductName(i, english ? 'en' : 'vi')}</b>
                <small>
                  {i.quantity} × {formatVnd(i.unitPrice)} {i.size ? `· ${i.size}` : ''}
                </small>
                {i.toppings?.length > 0 && <small>{i.toppings.map((name) => localizeToppingName(name, english ? 'en' : 'vi')).join(', ')}</small>}
                {(i.sugar || i.ice || i.note) && <small>{[i.sugar, localizePreference(i.ice, english ? 'en' : 'vi'), i.note].filter(Boolean).join(' · ')}</small>}
              </div>
              <b>{formatVnd(i.unitPrice * i.quantity)}</b>
            </div>
          ))}
        </div>
      </div>

      <aside>
        <div className={`cart checkout-summary${tableBillPending ? ' is-verifying-table' : ''}`}>
          <div className="cart-title">
            <div><span>ĐƠN HÀNG CỦA BẠN</span><h3>Tổng thanh toán</h3></div>
            <div className="checkout-summary-count">{items.reduce((sum, item) => sum + item.quantity, 0)} món</div>
          </div>
          {activeTableOrder ? (
            <div className="payment-note"><small>Món gọi thêm được gộp vào bill đang mở. Mã giảm giá và điểm sẽ được áp dụng khi thanh toán toàn bộ hóa đơn.</small></div>
          ) : (
            <>
              <div className="promo-box">
                <Tag size={16} />
                <input placeholder="Mã khuyến mãi" value={promoCode} onChange={(e) => { setPromoCode(e.target.value.toUpperCase()); setPromoPreview(null); setPromoError(''); setRedeemPoints(0); }} />{promoCode && (
  <button type="button" className="input-clear-btn" onClick={() => { setPromoCode(''); setPromoPreview(null); setPromoError(''); setRedeemPoints(0); }} aria-label="Xóa mã" tabIndex={-1}>
    <X size={13} />
  </button>
)}
                <button type="button" onClick={applyPromo}>Áp dụng</button>
              </div>
              {promoError && <p className="warning">{promoError}</p>}
              {promoPreview && <p className="ok">{promoPreview.description} — giảm {formatVnd(promoPreview.discount)}</p>}
            </>
          )}
          {user ? (
            <div className="loyalty-checkout">
              <div className="loyalty-checkout-heading">
                <span><Gift size={15} /> Điểm Năm Tháng</span>
                {loyaltyStatus === 'ready' ? (
                  <small>{english ? `You have ${(loyaltyBalance?.points ?? 0).toLocaleString('en-US')} points` : `Bạn có ${(loyaltyBalance?.points ?? 0).toLocaleString('vi-VN')} điểm`}</small>
                ) : loyaltyStatus === 'loading' ? (
                  <small className="loyalty-loading"><LoaderCircle size={13} /> Đang tải điểm…</small>
                ) : loyaltyStatus === 'fallback' ? (
                  <small>Quà chào mừng {WELCOME_POINTS} điểm · đang đồng bộ</small>
                ) : (
                  <button
                    className="loyalty-retry"
                    type="button"
                    onClick={() => setLoyaltyReload((current) => current + 1)}
                  >
                    Không tải được điểm · Thử lại
                  </button>
                )}
              </div>
              {activeTableOrder ? (
                <small>Đơn này là món gọi thêm vào bill đang mở; điểm sẽ được dùng khi thanh toán toàn bộ hóa đơn.</small>
              ) : canRedeemPoints ? (
                <>
                  <small>{english ? '100 points save 10,000 VND. Points can reduce up to 50% of this order and are deducted only after it is created.' : '100 điểm đổi 10.000đ. Điểm được giảm tối đa 50% giá trị đơn và chỉ bị trừ khi đơn được tạo thành công.'}</small>
                  <div className="loyalty-reward-options">
                    {[100, 200, 300].map((points) => (
                      <button key={points} type="button" disabled={points > maxRedeemablePoints} className={redeemPoints === points ? 'selected' : ''} onClick={() => selectReward(points)}>
                        {points} điểm<br /><b>−{formatVnd(discountForPoints(points))}</b>
                      </button>
                    ))}
                  </div>
                  {maxRedeemablePoints > 300 && (
                    <label className="loyalty-custom-reward">
                      <span>{english ? 'Use another amount' : 'Dùng số điểm khác'}</span>
                      <select value={redeemPoints} onChange={(event) => setRedeemPoints(Number(event.target.value))}>
                        <option value="0">{english ? 'Choose points' : 'Chọn số điểm'}</option>
                        {redeemablePointOptions.filter((points) => points > 300).map((points) => (
                          <option key={points} value={points}>{points.toLocaleString(english ? 'en-US' : 'vi-VN')} {english ? 'points' : 'điểm'} — {english ? 'save' : 'giảm'} {formatVnd(discountForPoints(points))}</option>
                        ))}
                      </select>
                      <small>{english ? `Up to ${maxRedeemablePoints.toLocaleString('en-US')} points can be used for this order.` : `Bạn có thể dùng tối đa ${maxRedeemablePoints.toLocaleString('vi-VN')} điểm cho đơn này.`}</small>
                    </label>
                  )}
                </>
              ) : loyaltyStatus === 'fallback' ? (
                <small>Bạn đã có quà chào mừng {WELCOME_POINTS} điểm. Điểm sẽ dùng được ngay khi hệ thống đồng bộ xong.</small>
              ) : (
                <small>{english ? 'Earn 1 point for every 10,000 VND spent. You need at least 100 points and a 10,000 VND order to redeem a discount.' : 'Chi tiêu đủ 10.000đ bạn nhận 1 điểm. Cần ít nhất 100 điểm và đơn từ 10.000đ để đổi giảm giá.'}</small>
              )}
            </div>
          ) : (
            <p className="muted" style={{ margin: '10px 0 0', fontSize: 11.5 }}>Đăng nhập để tích điểm và dùng ưu đãi thành viên.</p>
          )}
          <div className="total checkout-summary-row">
            <span>Tạm tính</span>
            <b>{formatVnd(subtotal)}</b>
          </div>
          {promoPreview && (
            <div className="total checkout-summary-row checkout-discount">
              <span>Giảm giá</span>
              <b>-{formatVnd(promoPreview.discount)}</b>
            </div>
          )}
          {loyaltyDiscount > 0 && (
            <div className="total checkout-summary-row checkout-discount">
              <span>Dùng {redeemPoints} điểm</span>
              <b>-{formatVnd(loyaltyDiscount)}</b>
            </div>
          )}
          <div className="total checkout-summary-row checkout-grand-total">
            <span>Thành tiền</span>
            <b>{formatVnd(total)}</b>
          </div>
          {user && !activeTableOrder && (
            <p className="loyalty-earn-hint"><Gift size={14} /> {english ? `This completed order will earn ${pointsForOrderTotal(total)} points (calculated after discounts).` : `Đơn hoàn tất sẽ nhận ${pointsForOrderTotal(total)} điểm (tính trên số tiền sau giảm giá).`}</p>
          )}
          <div className="payment-methods">
            {activeTableOrder ? (
              <><div className="payment-methods-heading"><span>Hóa đơn đang mở</span><small>Chưa thanh toán</small></div>
              <div className="payment-note"><small>Bàn {tableInfo?.code} đang có đơn #{activeTableOrder.orderCode} chưa thanh toán. Món gọi thêm lần này sẽ được cộng chung vào đơn đó — bạn chỉ cần thanh toán một lần khi rời quán.</small></div></>
            ) : (
              <><div className="payment-methods-heading"><span>Phương thức thanh toán</span><small>Chọn một hình thức</small></div>
              <div>
                <button type="button" disabled={submitting} className={paymentMethod === 'CASH' ? 'selected' : ''} onClick={() => setPaymentMethod('CASH')}><Banknote size={19} /><span>Tiền mặt</span>{paymentMethod === 'CASH' && <Check size={13} />}</button>
                <button type="button" disabled={submitting} className={paymentMethod === 'VNPAY' ? 'selected' : ''} onClick={() => setPaymentMethod('VNPAY')}><CreditCard size={19} /><span>VNPay</span>{paymentMethod === 'VNPAY' && <Check size={13} />}</button>
              </div>
              </>
            )}
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          {orderServiceStatus === 'unavailable' && <div className="form-error">Máy chủ đặt món chưa phản hồi. Vui lòng thử lại sau ít phút.</div>}
          <button className="primary" aria-busy={submitting} disabled={submitting} onClick={submit}>
            {submitting && <LoaderCircle className="checkout-button-spinner" size={17} />}
            {submitting ? (pendingGatewayPayment ? 'Đang thử lại thanh toán…' : 'Đang gửi đơn…') : activeTableOrder ? `Gọi thêm món vào đơn #${activeTableOrder.orderCode}` : pendingGatewayPayment ? 'Thử lại thanh toán VNPay' : 'Xác nhận đặt món'}
          </button>
          {tableBillPending && (
            <div className="checkout-table-verification" role="status">
              <LoaderCircle size={24} />
              <b>Đang kiểm tra hóa đơn của Bàn {tableCode}…</b>
              <small>Vui lòng chờ trong giây lát. Sau đó hệ thống sẽ hiển thị đúng luồng tạo đơn mới hoặc gọi thêm món.</small>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
