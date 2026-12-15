import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Circle, Coffee, Gift, MapPin, MessageSquareText, Minus, Pencil, Phone, Plus, ReceiptText, Trash2, UserRound, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import ItemPreferences from '../../components/ItemPreferences';
import { formatDateTime, formatVnd, STATUS_LABEL, ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL, pointsForOrderTotal } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useLanguage } from '../../lib/useLanguage';
import { localizeProductName } from '../../lib/productCopy';
import Loading from '../../components/Loading';
import { useCart } from '../../context/CartContext';

const STEPS = ['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED'];
const EN_STATUS = { CREATED: 'Awaiting confirmation', CONFIRMED: 'Confirmed', PREPARING: 'Preparing', READY: 'Ready', SERVED: 'Served', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };
const EN_ORDER_TYPE = { DINE_IN: 'Dine in', TAKEAWAY: 'Takeaway', DELIVERY: 'Delivery' };
const EN_PAYMENT = { CASH: 'Cash', QR: 'Bank transfer / QR', CARD: 'Card', VNPAY: 'VNPay' };
const VIETNAM_PHONE_PATTERN = /^(?:\+84|0)(?:3|5|7|8|9)\d{8}$/;
const normalizePhone = (value = '') => value.trim().replace(/[\s.-]/g, '');

export default function OrderTracking() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const english = useLanguage() === 'en';
  const { push } = useToast();
  const confirm = useConfirm();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [editingContact, setEditingContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [locatingDelivery, setLocatingDelivery] = useState(false);
  const [editingItems, setEditingItems] = useState(false);
  const [savingItems, setSavingItems] = useState(false);
  const [itemDrafts, setItemDrafts] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [contactForm, setContactForm] = useState({ customerName: '', customerPhone: '', deliveryAddress: '', note: '' });

  const load = useCallback(() => {
    Promise.all([api.get(`/orders/track/${encodeURIComponent(code)}`), api.get('/products').catch(() => [])])
      .then(([nextOrder, products]) => { setCatalogProducts(products || []); setOrder(nextOrder); })
      .catch(() => setError('Không tìm thấy đơn hàng này.'));
  }, [code]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
  }, [load]);

  useRealtime('/topic/orders', () => load());

  if (error) return <p className="empty">{error}</p>;
  if (!order) return <Loading />;

  const stepIndex = order.status === 'CANCELLED' ? -1 : STEPS.indexOf(order.status);
  const paid = order.paymentStatus === 'PAID';
  const statusLabel = (status) => english ? (EN_STATUS[status] || status) : (STATUS_LABEL[status] || status);
  const orderTypeLabel = (type) => english ? (EN_ORDER_TYPE[type] || type) : (ORDER_TYPE_LABEL[type] || type);
  const paymentMethod = english ? (EN_PAYMENT[order.paymentMethod] || 'Cash') : (PAYMENT_METHOD_LABEL[order.paymentMethod] || 'Tiền mặt');
  const onlinePayment = order.paymentMethod === 'VNPAY';
  const progressMessage = {
    CREATED: english ? 'Your order has been sent and is waiting for the café to confirm it.' : 'Đơn đã được gửi và đang chờ quán xác nhận.',
    CONFIRMED: english ? 'The café has confirmed your order and will start preparing it soon.' : 'Quán đã nhận đơn và sẽ bắt đầu pha chế sớm.',
    PREPARING: english ? 'Your order is being prepared.' : 'Đơn của bạn đang được pha chế.',
    READY: english ? 'Your order is ready for collection.' : 'Đơn đã sẵn sàng để nhận.',
    SERVED: order.orderType === 'DELIVERY' ? (english ? 'Your order is on its way to you.' : 'Đơn đang trong quá trình giao tới bạn.') : (english ? 'Your order has been served.' : 'Đơn đã được phục vụ.'),
    COMPLETED: english ? 'Your order is complete. Thank you for choosing Năm Tháng Coffee!' : 'Đơn đã hoàn tất. Cảm ơn bạn đã ủng hộ Năm Tháng Coffee!',
  };
  const paymentMessage = paid
    ? `Thanh toán ${paymentMethod} đã thành công. ${progressMessage[order.status] || ''}`.trim()
    : onlinePayment
      ? `Đơn đang chờ thanh toán ${paymentMethod}. Vui lòng hoàn tất giao dịch trên cổng thanh toán.`
      : (english ? 'Your order has been created. Please pay our staff when you collect it.' : 'Hóa đơn đã được tạo. Vui lòng thanh toán cho nhân viên khi nhận đồ.');
  const paymentState = paid ? (english ? 'Paid' : 'Đã thanh toán') : onlinePayment ? `${english ? 'Awaiting payment' : 'Chờ thanh toán'} ${paymentMethod}` : (english ? 'Pay at counter' : 'Thanh toán tại quầy');
  const canEditOrder = ['CREATED', 'CONFIRMED'].includes(order.status);
  const canEditContact = canEditOrder && !order.table;
  const openContactEditor = () => {
    setContactForm({
      customerName: order.customerName || '',
      customerPhone: order.customerPhone || '',
      deliveryAddress: order.deliveryAddress || '',
      note: order.note || '',
    });
    setEditingContact(true);
  };
  const saveContact = async (event) => {
    event.preventDefault();
    const customerPhone = normalizePhone(contactForm.customerPhone);
    if (!VIETNAM_PHONE_PATTERN.test(customerPhone)) {
      push('Vui lòng nhập số điện thoại Việt Nam hợp lệ, ví dụ 0901234567.', 'error');
      return;
    }
    if (order.orderType === 'DELIVERY' && !contactForm.deliveryAddress.trim()) {
      push('Vui lòng nhập địa chỉ giao hàng.', 'error');
      return;
    }
    setSavingContact(true);
    try {
      const updated = await api.patch(`/orders/${order.id}/contact`, { ...contactForm, customerPhone });
      setOrder(updated);
      setEditingContact(false);
      push('Đã cập nhật thông tin nhận món.', 'success');
    } catch (requestError) {
      push(requestError?.message || 'Chưa thể cập nhật thông tin đơn hàng.', 'error');
    } finally {
      setSavingContact(false);
    }
  };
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
        setContactForm((current) => ({ ...current, deliveryAddress: address }));
        push('Đã cập nhật địa chỉ từ vị trí hiện tại.', 'success');
      } catch {
        setContactForm((current) => ({ ...current, deliveryAddress: `Vị trí hiện tại: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}` }));
        push('Đã lưu tọa độ hiện tại. Bạn có thể bổ sung số nhà nếu cần.', 'info');
      } finally { setLocatingDelivery(false); }
    }, () => {
      setLocatingDelivery(false);
      push('Không thể lấy vị trí. Hãy cho phép quyền vị trí trên trình duyệt hoặc nhập địa chỉ thủ công.', 'error');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };
  const openItemEditor = () => {
    setItemDrafts(order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      size: item.size || null,
      toppings: item.toppings ? item.toppings.split(',').map((value) => value.trim()).filter(Boolean) : [],
      sugar: item.sugar,
      ice: item.ice,
      note: item.note,
    })));
    setEditingItems(true);
  };
  const saveItems = async () => {
    if (!itemDrafts.length) {
      push('Đơn cần có ít nhất một món.', 'error');
      return;
    }
    setSavingItems(true);
    try {
      const updated = await api.patch(`/orders/${order.id}/items`, { items: itemDrafts.map(({ productId, quantity, size, toppings, sugar, ice, note }) => ({ productId, quantity: Math.max(1, Number(quantity) || 1), size, toppings, sugar, ice, note })) });
      setOrder(updated);
      setEditingItems(false);
      push('Đã cập nhật số lượng món trong đơn.', 'success');
    } catch (requestError) {
      push(requestError?.message || 'Chưa thể cập nhật món trong đơn.', 'error');
    } finally { setSavingItems(false); }
  };
  const cancelOrder = async () => {
    const accepted = await confirm({ title: `Hủy đơn #${order.code}?`, message: 'Đơn chưa được pha chế. Nguyên liệu sẽ được hoàn lại và đơn không thể khôi phục.', tone: 'danger', confirmLabel: 'Hủy đơn' });
    if (!accepted) return;
    try {
      const updated = await api.post(`/orders/${order.id}/cancel`);
      setOrder(updated);
      push('Đơn đã được hủy.', 'success');
    } catch (requestError) {
      push(requestError?.message || 'Chưa thể hủy đơn.', 'error');
    }
  };
  const productForItem = (item) => catalogProducts.find((product) => Number(product.id) === Number(item.productId));
  const itemName = (item) => {
    const product = productForItem(item);
    return localizeProductName({ ...item, name: item.productName || product?.name || (english ? 'Unavailable item' : 'Món không còn trong thực đơn') }, english ? 'en' : 'vi');
  };
  const reorder = () => {
    let added = 0;
    order.items.forEach((item) => {
      const product = productForItem(item);
      if (!product?.available || product.outOfStock) return;
      const quantity = Math.max(1, Number(item.quantity) || 1);
      addItem(product, { size: item.size || null, toppings: item.toppings ? item.toppings.split(',').map((value) => value.trim()).filter(Boolean) : [], quantity, unitPrice: Number(item.lineTotal || 0) / quantity || Number(product.basePrice), sugar: item.sugar || null, ice: item.ice || null, note: item.note || '' });
      added += 1;
    });
    if (!added) { push(english ? 'These items are no longer available to order.' : 'Các món trong đơn này hiện không còn bán.', 'error'); return; }
    push(english ? 'Available items have been added to your cart.' : 'Các món còn bán đã được thêm vào giỏ hàng.', 'success');
    navigate('/gio-hang');
  };

  return (
    <div>
      <div className="section-head">
        <div>
          <p className="receipt-kicker">{english ? 'YOUR ORDER' : 'HÓA ĐƠN CỦA BẠN'}</p>
          <h2>{english ? 'Order' : 'Đơn'} #{order.code}</h2>
        </div>
        <Link className="link-btn" to="/menu">
          {paid ? (english ? 'Order more (new order)' : 'Gọi thêm món (đơn mới)') : (english ? 'Order more' : 'Đặt thêm món')}
        </Link>
      </div>

      <section className={`receipt-thanks ${paid ? 'is-paid' : 'is-cash'}`}>
        <div className="receipt-icon"><ReceiptText size={23} /></div>
        <div>
          <b>{paid ? (english ? 'Thank you for your payment!' : 'Cảm ơn bạn đã thanh toán!') : (english ? 'Thank you for your order!' : 'Cảm ơn bạn đã đặt món!')}</b>
          <p>
            {paymentMessage}
          </p>
        </div>
        <span className="receipt-payment-state">{paymentState}</span>
      </section>

      <div className="panel">
        <div className="tracking">
          <Coffee size={22} />
          <div>
            <small>{order.table ? (english ? 'Table' : 'Bàn') : (english ? 'Fulfilment' : 'Hình thức nhận')}</small>
            <b>{order.table ? order.table.name || order.table.code : orderTypeLabel(order.orderType)}</b>
          </div>
          <span className={`status-pill ${order.status}`}>{statusLabel(order.status)}</span>
        </div>
        {!order.table && order.deliveryAddress && (
          <p className="muted" style={{ marginTop: 10 }}>{english ? 'Delivery address:' : 'Giao tới:'} {order.deliveryAddress}</p>
        )}

        {order.status === 'CANCELLED' ? (
          <div className="warning" style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span>{english ? 'This order has been cancelled. You can order the available items again.' : 'Đơn hàng này đã bị huỷ. Bạn có thể đặt lại các món còn bán.'}</span>
            <button type="button" className="btn dark" onClick={reorder}>{english ? 'Order again' : 'Đặt lại'}</button>
          </div>
        ) : (
          <div className="grid-2" style={{ gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`, marginTop: 24 }}>
            {STEPS.map((step, idx) => (
              <div key={step} className="center">
                {idx <= stepIndex ? <CheckCircle2 size={22} color="#287156" /> : <Circle size={22} color="#d8cfc4" />}
                <p style={{ fontSize: 11, marginTop: 6 }}>{statusLabel(step)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {!order.table && (
        <section className="panel order-contact-panel">
          <div className="receipt-title-row">
            <div>
              <p className="receipt-kicker">{english ? 'ORDER DETAILS' : 'THÔNG TIN NHẬN MÓN'}</p>
              <h2>{order.orderType === 'DELIVERY' ? (english ? 'Delivery details' : 'Thông tin giao hàng') : (english ? 'Contact details' : 'Thông tin liên hệ')}</h2>
            </div>
            {canEditContact && !editingContact && (
              <button type="button" className="btn soft" onClick={openContactEditor}><Pencil size={14} /> {english ? 'Edit' : 'Chỉnh sửa'}</button>
            )}
          </div>
          {editingContact ? (
            <form className="order-contact-form" onSubmit={saveContact}>
              <label>{english ? 'Recipient' : 'Người nhận'}<input value={contactForm.customerName} onChange={(event) => setContactForm((current) => ({ ...current, customerName: event.target.value }))} placeholder={english ? 'Recipient name' : 'Tên người nhận'} maxLength="100" /></label>
              <label>{english ? 'Phone number' : 'Số điện thoại'}<input type="tel" inputMode="tel" value={contactForm.customerPhone} onChange={(event) => setContactForm((current) => ({ ...current, customerPhone: event.target.value }))} placeholder="0901234567" maxLength="12" required /></label>
              {order.orderType === 'DELIVERY' && <label className="span-two">{english ? 'Delivery address' : 'Địa chỉ giao hàng'}<textarea value={contactForm.deliveryAddress} onChange={(event) => setContactForm((current) => ({ ...current, deliveryAddress: event.target.value }))} placeholder={english ? 'House number, street, ward...' : 'Số nhà, đường, phường/xã...'} required /><button type="button" className="btn soft order-location-button" onClick={useCurrentDeliveryLocation} disabled={locatingDelivery}><MapPin size={14} /> {locatingDelivery ? (english ? 'Getting location...' : 'Đang lấy vị trí...') : (english ? 'Use current location' : 'Dùng vị trí hiện tại')}</button></label>}
              <label className="span-two">{english ? 'Note for the café' : 'Ghi chú cho quán'}<textarea value={contactForm.note} onChange={(event) => setContactForm((current) => ({ ...current, note: event.target.value }))} placeholder={english ? 'e.g. call before delivery' : 'Ví dụ: gọi trước khi giao hàng'} /></label>
              <div className="order-contact-actions span-two"><button type="button" className="btn soft" onClick={() => setEditingContact(false)}><X size={14} /> {english ? 'Cancel' : 'Bỏ qua'}</button><button type="submit" className="btn dark" disabled={savingContact}>{savingContact ? (english ? 'Saving...' : 'Đang lưu...') : (english ? 'Save details' : 'Lưu thông tin')}</button></div>
            </form>
          ) : (
            <>
              <div className="order-contact-grid">
                <div><UserRound size={16} /><span>{english ? 'Recipient' : 'Người nhận'}</span><b>{order.customerName || order.customer?.fullName || (english ? 'Not provided' : 'Chưa cung cấp')}</b></div>
                <div><Phone size={16} /><span>{english ? 'Phone number' : 'Số điện thoại'}</span><b>{order.customerPhone || (english ? 'Not provided' : 'Chưa cung cấp')}</b></div>
                {order.orderType === 'DELIVERY' && <div className="wide"><MapPin size={16} /><span>{english ? 'Delivery address' : 'Địa chỉ giao hàng'}</span><b>{order.deliveryAddress || (english ? 'Not provided' : 'Chưa cung cấp')}</b></div>}
                {order.note && <div className="wide"><MessageSquareText size={16} /><span>{english ? 'Note' : 'Ghi chú'}</span><b>{order.note}</b></div>}
              </div>
              {!canEditContact && order.status !== 'CANCELLED' && <p className="order-contact-lock">{english ? 'These details are locked once the café starts preparing the order.' : 'Thông tin nhận món đã được khóa sau khi quán bắt đầu pha chế.'}</p>}
            </>
          )}
        </section>
      )}

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="receipt-title-row">
          <h2>{english ? 'Order summary' : 'Chi tiết hóa đơn'}</h2>
          <div className="order-detail-actions">{canEditOrder && !editingItems && <><button type="button" className="btn soft" onClick={openItemEditor}><Pencil size={14} /> {english ? 'Edit items' : 'Chỉnh món'}</button><button type="button" className="btn danger" onClick={cancelOrder}>{english ? 'Cancel order' : 'Hủy đơn'}</button></>}{order.createdAt && <span>{formatDateTime(order.createdAt)}</span>}</div>
        </div>
        {editingItems ? <div className="order-item-editor">{itemDrafts.map((item, index) => <div className="order-item-edit-row" key={item.id || `${item.productId}-${index}`}><div><b>{itemName(item)}</b><small>{item.size ? `Size ${item.size}` : ''} {item.toppings?.length ? `· ${item.toppings.join(', ')}` : ''}</small></div><div className="counter"><button type="button" disabled={Number(item.quantity) <= 1} onClick={() => setItemDrafts((items) => items.map((current, currentIndex) => currentIndex === index ? { ...current, quantity: Math.max(1, current.quantity - 1) } : current))}><Minus size={13} /></button><input type="number" min="1" value={item.quantity} onChange={(event) => setItemDrafts((items) => items.map((current, currentIndex) => currentIndex === index ? { ...current, quantity: Math.max(1, Number(event.target.value) || 1) } : current))} /><button type="button" onClick={() => setItemDrafts((items) => items.map((current, currentIndex) => currentIndex === index ? { ...current, quantity: current.quantity + 1 } : current))}><Plus size={13} /></button></div><button type="button" className="round danger" onClick={() => setItemDrafts((items) => items.filter((_, currentIndex) => currentIndex !== index))} aria-label={`${english ? 'Remove' : 'Bỏ'} ${itemName(item)}`}><Trash2 size={14} /></button></div>)}<div className="order-contact-actions"><button type="button" className="btn soft" onClick={() => setEditingItems(false)}>{english ? 'Cancel' : 'Bỏ qua'}</button><button type="button" className="btn dark" onClick={saveItems} disabled={savingItems}>{savingItems ? (english ? 'Saving...' : 'Đang lưu...') : (english ? 'Save items' : 'Lưu món')}</button></div></div> : order.items.map((i) => (
          <div className="order-line" key={i.id}>
            {i.productId ? <Link to={`/menu/${i.productId}`} state={{ product: productForItem(i) }} className="order-item-link">{i.quantity} × {itemName(i)} {i.size ? `(${i.size})` : ''} {i.toppings ? `+ ${i.toppings}` : ''}</Link> : <span>{i.quantity} × {itemName(i)} {i.size ? `(${i.size})` : ''} {i.toppings ? `+ ${i.toppings}` : ''}</span>}<ItemPreferences item={i} />
            <span>{formatVnd(i.lineTotal)}</span>
          </div>
        ))}
        <div className="total" style={{ marginTop: 10 }}>
          <span>{english ? 'Subtotal' : 'Tạm tính'}</span>
          <b>{formatVnd(order.subtotal)}</b>
        </div>
        {Number(order.discount) > 0 && (
          <div className="total">
            <span>{english ? 'Promotion' : 'Khuyến mãi'}</span>
            <b>-{formatVnd(order.discount)}</b>
          </div>
        )}
        {Number(order.loyaltyDiscount) > 0 && (
          <div className="total">
            <span>{english ? `Loyalty points (${order.loyaltyPointsUsed} points)` : `Điểm tích luỹ (${order.loyaltyPointsUsed} điểm)`}</span>
            <b>-{formatVnd(order.loyaltyDiscount)}</b>
          </div>
        )}
        <div className="total">
          <span>{english ? 'Total' : 'Thành tiền'}</span>
          <b>{formatVnd(order.total)}</b>
        </div>
        <div className={`receipt-payment-note ${paid ? 'is-paid' : 'is-cash'}`}>
          <span>{english ? 'Method' : 'Phương thức'}: {paymentMethod}</span>
          <b>{paymentState}</b>
        </div>
        {order.customer && (
          <p className="loyalty-earn-hint" style={{ marginTop: 10 }}>
            <Gift size={12} />
            {order.status === 'COMPLETED'
              ? (english ? `You earned ${pointsForOrderTotal(order.total)} loyalty points from this order` : `Bạn đã được cộng ${pointsForOrderTotal(order.total)} điểm tích luỹ từ đơn này`)
              : (english ? `You will earn ${pointsForOrderTotal(order.total)} loyalty points when this order is complete` : `Dự kiến nhận ${pointsForOrderTotal(order.total)} điểm tích luỹ khi đơn hoàn tất`)}
          </p>
        )}
      </div>
    </div>
  );
}
