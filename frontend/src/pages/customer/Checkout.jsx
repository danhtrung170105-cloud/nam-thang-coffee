import { Banknote, Check, CreditCard, Gift, LoaderCircle, Tag, WalletCards } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { discountForPoints, formatVnd, ORDER_TYPE_LABEL, POINTS_PER_DISCOUNT_UNIT, pointsForOrderTotal } from '../../lib/format';
import OrderFlowSteps from '../../components/OrderFlowSteps';
import '../../components/order-flow-steps.css';
import './checkout-payment.css';
import './loyalty-checkout-feedback.css';

const ORDER_TYPES = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];
const WELCOME_POINTS = 50;
function GatewayQr({ url, data, alt }) {
  const [image, setImage] = useState(url || '');
  useEffect(() => {
    let active = true;
    if (url) { setImage(url); return undefined; }
    if (!data) { setImage(''); return undefined; }
    QRCode.toDataURL(data, { width: 280, margin: 1 }).then((value) => active && setImage(value)).catch(() => active && setImage(''));
    return () => { active = false; };
  }, [url, data]);
  return image ? <img className="momo-qr-image" src={image} alt={alt} /> : <p className="warning">Không tạo được ảnh QR. Bạn có thể mở ứng dụng qua nút bên dưới.</p>;
}

export default function Checkout() {
  const { items, subtotal, tableCode, setTableCode, fulfillment, setFulfillment, clear, restoreItems } = useCart();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const { orderType, customerName, customerPhone, deliveryAddress } = fulfillment;

  const [tableInput, setTableInput] = useState(tableCode || '');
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
  const [qrPayment, setQrPayment] = useState(null);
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

  // ZaloPay confirms the payment server-to-server. Poll the order only while the
  // QR dialog is open so a customer gets an immediate receipt even if they scanned
  // with another device; the browser never marks an order paid on its own.
  useEffect(() => {
    if (!qrPayment?.orderCode) return undefined;
    let active = true;
    const check = async () => {
      try {
        const order = await api.get(`/orders/track/${encodeURIComponent(qrPayment.orderCode)}`);
        if (active && order.paymentStatus === 'PAID') {
          setQrPayment(null);
          push(`Thanh toán ${qrPayment.provider} thành công. Cảm ơn bạn!`, 'success');
          navigate(`/don-hang/${order.code}`);
        }
      } catch {
        // Keep the QR available. The next poll will retry; a temporary network loss
        // must not be presented as a failed payment.
      }
    };
    check();
    const timer = window.setInterval(check, 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [qrPayment?.orderCode, qrPayment?.provider, navigate, push]);

  const lookupTable = async (code) => {
    const requestId = ++tableLookupSeq.current;
    setTableError('');
    setTableInfo(null);
    setActiveTableOrder(null);
    setVerifiedTableCode(null);
    if (!code) {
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
          if (['VNPAY', 'ZALOPAY'].includes(session.paymentMethod)) {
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

  const openZaloPay = async (order) => {
    const payment = await api.post(`/payments/zalopay/create/${order.id}`);
    if (!payment.qrCodeData && !payment.payUrl) {
      throw new Error('ZaloPay chưa trả về mã QR cho giao dịch này');
    }
    setPendingGatewayPayment(null);
    rememberPendingOnlineCart(order);
    clear();
    setQrPayment({ ...payment, provider: 'ZaloPay' });
  };

  const submit = async () => {
    if (submitting) return;
    setError('');

    // Do not create duplicate orders after a payment gateway fails to initialize.
    // The confirmation button retries exactly the existing unpaid order instead.
    if (pendingGatewayPayment) {
      setSubmitting(true);
      try {
        if (pendingGatewayPayment.provider === 'ZALOPAY') {
          await openZaloPay(pendingGatewayPayment.order);
        } else {
          await openVnPay(pendingGatewayPayment.order);
        }
      } catch (payErr) {
        await cancelUnpaidOnlineOrder(pendingGatewayPayment.order);
        setPendingGatewayPayment(null);
        const label = pendingGatewayPayment.provider === 'ZALOPAY' ? 'ZaloPay' : 'VNPay';
        setError(`Không thể kết nối ${label}; đơn chưa thanh toán đã được hủy. Các món vẫn ở trong giỏ hàng để bạn thử lại.`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (orderServiceStatus === 'warming') {
      setError('Đang kết nối máy chủ đặt món. Vui lòng chờ trong giây lát.');
      return;
    }

    if (orderType === 'DINE_IN' && !tableInfo) {
      setTableError('Vui lòng nhập đúng mã bàn trước khi đặt món');
      return;
    }
    if (orderType !== 'DINE_IN' && !customerPhone?.trim()) {
      setError('Vui lòng nhập số điện thoại liên hệ');
      return;
    }
    if (orderType === 'DELIVERY' && !deliveryAddress?.trim()) {
      setError('Vui lòng nhập địa chỉ giao hàng');
      return;
    }
    setSubmitting(true);
    try {
      if (orderType === 'DINE_IN' && activeTableOrder) {
        const order = await api.post('/orders/add-items-to-table', {
          tableCode: tableInfo.code,
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, size: i.size, toppings: i.toppings })),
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
        customerPhone: orderType !== 'DINE_IN' ? customerPhone : undefined,
        deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress : undefined,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, size: i.size, toppings: i.toppings })),
        promotionCode: promoPreview ? promoCode.trim() : undefined,
        note: note || undefined,
        paymentMethod,
        redeemPoints: redeemPoints > 0 ? redeemPoints : undefined,
      };
      let order;
      try {
        order = await api.post('/orders', orderPayload);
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
          setError('Không thể mở VNPay. Đơn chưa thanh toán đã được hủy; các món vẫn ở trong giỏ để bạn thử lại.');
          return;
        }
      }

      if (paymentMethod === 'ZALOPAY') {
        try {
          await openZaloPay(order);
          return;
        } catch (payErr) {
          await cancelUnpaidOnlineOrder(order);
          setError('Không thể tạo mã ZaloPay. Đơn chưa thanh toán đã được hủy; các món vẫn ở trong giỏ để bạn thử lại.');
          return;
        }
      }

      clear();
      push('Đặt món thành công! Đang theo dõi đơn của bạn...', 'success');
      navigate(`/don-hang/${order.code}`);
    } catch (err) {
      setError(err.message || 'Đặt món thất bại, vui lòng thử lại');
    } finally {
      setSubmitting(false);
    }
  };

  const subtotalAfterPromo = Math.max(0, subtotal - (promoPreview?.discount || 0));
  const maxRedeemablePoints = loyaltyBalance
    ? Math.min(loyaltyBalance.points, Math.floor(subtotalAfterPromo / 10_000) * POINTS_PER_DISCOUNT_UNIT)
    : 0;
  const loyaltyDiscount = redeemPoints > 0 ? Math.min(subtotalAfterPromo, discountForPoints(redeemPoints)) : 0;
  const total = subtotalAfterPromo - loyaltyDiscount;
  const canRedeemPoints = Boolean(user && loyaltyStatus === 'ready' && loyaltyBalance && !activeTableOrder && maxRedeemablePoints >= POINTS_PER_DISCOUNT_UNIT);
  const tableBillPending = orderType === 'DINE_IN' && Boolean(tableCode) && !tableError && (tableVerification || tableCode !== verifiedTableCode);

  const selectReward = (points) => {
    if (points > maxRedeemablePoints) return;
    setRedeemPoints((current) => current === points ? 0 : points);
  };

  return (
    <div className="menu-layout">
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
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input value={tableInput} onChange={(e) => setTableInput(e.target.value.toUpperCase())} placeholder="VD: T01" />
                    <button type="button" className="btn dark" onClick={() => { lookupTable(tableInput); setShowTableInput(false); }}>
                      Xác nhận
                    </button>
                  </div>
                  {tableError && <p className="warning">{tableError}</p>}
                </>
              )}
              {!user && <p className="muted" style={{ marginTop: 8 }}>Bạn đang đặt món với tư cách khách. Đăng nhập để tích điểm cho đơn này.</p>}
            </div>
          )}

          {orderType !== 'DINE_IN' && (
            <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
              <div className="field">
                <label>Tên người nhận (tuỳ chọn)</label>
                <input value={customerName} onChange={(e) => setFulfillment({ customerName: e.target.value })} placeholder="VD: Anh Tuấn" />
              </div>
              <div className="field">
                <label>Số điện thoại liên hệ</label>
                <input value={customerPhone} onChange={(e) => setFulfillment({ customerPhone: e.target.value })} placeholder="VD: 0901234567" />
              </div>
              {orderType === 'DELIVERY' && (
                <div className="field">
                  <label>Địa chỉ giao hàng</label>
                  <textarea
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setFulfillment({ deliveryAddress: e.target.value })}
                    placeholder="Số nhà, đường, phường/xã..."
                  />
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
            <label>Ghi chú cho quán (tuỳ chọn)</label>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: ít đá, giao ra bàn ngay khi xong..." />
          </div>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <h2>Món đã chọn</h2>
          {items.map((i) => (
            <div className="row" key={i.key}>
              <div className="grow">
                <b>{i.name}</b>
                <small>
                  {i.quantity} × {formatVnd(i.unitPrice)} {i.size ? `· ${i.size}` : ''}
                </small>
                {(i.sugar || i.ice || i.note) && <small>{[i.sugar, i.ice, i.note].filter(Boolean).join(' · ')}</small>}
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
                <input placeholder="Mã khuyến mãi" value={promoCode} onChange={(e) => { setPromoCode(e.target.value.toUpperCase()); setPromoPreview(null); setPromoError(''); setRedeemPoints(0); }} />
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
                  <small>Bạn có {(loyaltyBalance?.points ?? 0).toLocaleString('vi-VN')} điểm</small>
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
                  <small>100 điểm đổi 10.000đ giảm trực tiếp cho đơn này. Điểm chỉ bị trừ khi đơn được tạo thành công.</small>
                  <div className="loyalty-reward-options">
                    {[100, 200, 300].map((points) => (
                      <button key={points} type="button" disabled={points > maxRedeemablePoints} className={redeemPoints === points ? 'selected' : ''} onClick={() => selectReward(points)}>
                        {points} điểm<br /><b>−{formatVnd(discountForPoints(points))}</b>
                      </button>
                    ))}
                  </div>
                </>
              ) : loyaltyStatus === 'fallback' ? (
                <small>Bạn đã có quà chào mừng {WELCOME_POINTS} điểm. Điểm sẽ dùng được ngay khi hệ thống đồng bộ xong.</small>
              ) : (
                <small>Chi tiêu đủ 10.000đ bạn nhận 1 điểm. Cần ít nhất 100 điểm và đơn từ 10.000đ để đổi giảm giá.</small>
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
            <p className="loyalty-earn-hint"><Gift size={14} /> Đơn hoàn tất sẽ nhận {pointsForOrderTotal(total)} điểm (tính trên số tiền sau giảm giá).</p>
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
                <button type="button" disabled={submitting} className={paymentMethod === 'ZALOPAY' ? 'selected' : ''} onClick={() => setPaymentMethod('ZALOPAY')}><WalletCards size={19} /><span>ZaloPay</span>{paymentMethod === 'ZALOPAY' && <Check size={13} />}</button>
              </div>
              <div className="payment-note">
                {paymentMethod === 'CASH' && <small>{orderType === 'DINE_IN' && 'Thanh toán tiền mặt tại quầy sau khi dùng xong.'}{orderType === 'TAKEAWAY' && 'Thanh toán tiền mặt khi đến lấy hàng.'}{orderType === 'DELIVERY' && 'Thanh toán tiền mặt khi nhân viên giao hàng đến (COD).'}</small>}
                {paymentMethod === 'VNPAY' && <small>Bạn sẽ được chuyển sang cổng VNPay để thanh toán trước khi quán bắt đầu làm.</small>}
                {paymentMethod === 'ZALOPAY' && <small>Mã QR ZaloPay sẽ hiện ngay sau khi tạo đơn. Quán chỉ nhận thanh toán khi ZaloPay xác nhận giao dịch.</small>}
              </div></>
            )}
          </div>
          {error && <div className="form-error">{error}</div>}
          {orderServiceStatus === 'unavailable' && <div className="form-error">Máy chủ đặt món chưa phản hồi. Vui lòng thử lại sau ít phút.</div>}
          <button className="primary" aria-busy={submitting} disabled={submitting || tableBillPending || (orderType === 'DINE_IN' && (!tableInfo || Boolean(tableError))) || items.length === 0 || orderServiceStatus === 'warming'} onClick={submit}>
            {submitting && <LoaderCircle className="checkout-button-spinner" size={17} />}
            {submitting ? (pendingGatewayPayment ? 'Đang thử lại thanh toán…' : 'Đang gửi đơn…') : orderServiceStatus === 'warming' ? 'Đang kết nối máy chủ…' : activeTableOrder ? `Gọi thêm món vào đơn #${activeTableOrder.orderCode}` : pendingGatewayPayment ? `Thử lại thanh toán ${pendingGatewayPayment.provider === 'ZALOPAY' ? 'ZaloPay' : 'VNPay'}` : 'Xác nhận đặt món'}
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
      {qrPayment && (
        <div className="momo-qr-backdrop" role="dialog" aria-modal="true" aria-labelledby="momo-qr-title">
          <section className="momo-qr-dialog">
            <span className="receipt-kicker">THANH TOÁN {qrPayment.provider.toUpperCase()}</span>
            <h2 id="momo-qr-title">Quét mã QR để thanh toán</h2>
            <p>Đơn <b>#{qrPayment.orderCode}</b> đang chờ thanh toán. Sau khi {qrPayment.provider} xác nhận, hóa đơn sẽ tự cập nhật.</p>
            <GatewayQr url={qrPayment.qrCodeUrl} data={qrPayment.qrCodeData} alt={`Mã QR thanh toán ${qrPayment.provider}`} />
            <p className="momo-qr-total">{formatVnd(qrPayment.amount)}</p>
            <div className="momo-qr-actions">
              {(qrPayment.deeplink || qrPayment.payUrl) && (
                <a className="btn dark" href={qrPayment.deeplink || qrPayment.payUrl} target="_blank" rel="noreferrer">Mở {qrPayment.provider}</a>
              )}
              <button type="button" className="btn" onClick={() => navigate(`/don-hang/${qrPayment.orderCode}`)}>Xem hóa đơn</button>
            </div>
            <small className="muted">Đừng đóng trang khi đang thanh toán. Bạn vẫn có thể xem hóa đơn nếu cần quay lại sau.</small>
          </section>
        </div>
      )}
    </div>
  );
}
