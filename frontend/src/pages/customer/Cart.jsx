import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL } from '../../lib/format';
import StatusPill from '../../components/StatusPill';
import AuthRequiredModal from '../../components/AuthRequiredModal';
import { useConfirm } from '../../context/ConfirmContext';
import { useLanguage } from '../../lib/useLanguage';
import { localizePreference, localizeProductName, localizeToppingName } from '../../lib/productCopy';
import './cart-shop.css';

const orderTabs = (english) => [
  { key: 'ALL', label: english ? 'All' : 'Tất cả', statuses: null },
  { key: 'CREATED', label: english ? 'Awaiting confirmation' : 'Chờ xác nhận', statuses: ['CREATED'] },
  { key: 'PROCESSING', label: english ? 'In progress' : 'Đang xử lý', statuses: ['CONFIRMED', 'PREPARING'] },
  { key: 'READY', label: english ? 'Ready for pickup' : 'Sẵn sàng nhận', statuses: ['READY', 'SERVED'] },
  { key: 'COMPLETED', label: english ? 'Completed' : 'Hoàn thành', statuses: ['COMPLETED'] },
  { key: 'CANCELLED', label: english ? 'Cancelled' : 'Đã hủy', statuses: ['CANCELLED'] },
];

// Ô số lượng trong giỏ hàng: cho phép gõ tay trực tiếp thay vì chỉ bấm +/-.
// Giữ giá trị nháp riêng (draft) để không bị "nhảy" lại giá trị cũ khi người dùng
// xoá trống ô để gõ số mới; chỉ commit về CartContext khi rời khỏi ô (blur) hoặc
// người dùng nhập số hợp lệ.
function CartQtyInput({ item, updateQuantity, decreaseQuantity }) {
  const [draft, setDraft] = useState(String(item.quantity));
  useEffect(() => { setDraft(String(item.quantity)); }, [item.quantity]);
  const commit = (raw) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 1) { setDraft(String(item.quantity)); return; }
    updateQuantity(item.key, n);
  };
  return (
    <div className="counter">
      <button onClick={() => decreaseQuantity(item)}><Minus size={13} /></button>
      <input
        type="number"
        inputMode="numeric"
        min="1"
        value={draft}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw === '') { setDraft(''); return; }
          const value = parseInt(raw, 10);
          setDraft(Number.isFinite(value) && value >= 1 ? raw : '1');
        }}
        onBlur={(event) => commit(event.target.value)}
      />
      <button onClick={() => updateQuantity(item.key, item.quantity + 1)}><Plus size={13} /></button>
    </div>
  );
}

export default function Cart() {
  const { items, updateQuantity, removeItem, subtotal } = useCart();
  const { user } = useAuth(); const navigate = useNavigate();
  const confirm = useConfirm();
  const english = useLanguage() === 'en';
  const [orders, setOrders] = useState([]); const [tab, setTab] = useState('ALL');
  // An toàn hai lớp: món thêm vào giỏ đã bị chặn từ Thực đơn nếu chưa đăng ký, nhưng vẫn
  // kiểm tra lại ngay tại nút "Đặt món" phòng khi khách đăng xuất giữa chừng.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const goCheckout = () => { if (!user) { setShowAuthPrompt(true); return; } navigate('/thanh-toan'); };
  // Khi nhân sự mở giao diện khách, họ cũng phải xem được các đơn do chính tài khoản
  // đó tạo; chỉ khách vãng lai mới không có lịch sử theo tài khoản.
  useEffect(() => { if (user) api.get('/orders/mine').then(setOrders).catch(() => setOrders([])); else setOrders([]); }, [user]);
  // Giỏ hàng cũng hiển thị lịch sử đơn. Tải lại từ /mine khi có sự kiện để trạng thái
  // ở đây không chậm hơn trang “Đơn hàng của tôi” sau khi pha chế hoặc thu ngân cập nhật.
  useRealtime('/topic/orders', () => {
    if (user) api.get('/orders/mine').then(setOrders).catch(() => {});
  });
  const visibleOrders = useMemo(() => {
    const selectedTab = orderTabs(english).find((item) => item.key === tab);
    return !selectedTab?.statuses ? orders : orders.filter((order) => selectedTab.statuses.includes(order.status));
  }, [orders, tab, english]);
  const confirmRemoveItem = async (key) => {
    if (await confirm({ message: 'Bỏ món này khỏi giỏ hàng?', tone: 'danger', confirmLabel: 'Bỏ món' })) removeItem(key);
  };
  const decreaseQuantity = (item) => {
    if (item.quantity === 1) return confirmRemoveItem(item.key);
    updateQuantity(item.key, item.quantity - 1);
  };

  return <div className="cart-shop-page">
    <div className="menu-layout">
      <div>
        <div className="section-head"><h2>{english ? 'Your cart' : 'Giỏ hàng của bạn'}</h2></div>
        {items.length ? <div className="panel">{items.map((i) => <div className="row" key={i.key}><div className="grow"><b>{localizeProductName(i, english ? 'en' : 'vi')}</b><small>{i.size ? `Size ${i.size}` : ''} {i.toppings?.length ? `· ${i.toppings.map((name) => localizeToppingName(name, english ? 'en' : 'vi')).join(', ')}` : ''}</small>{(i.sugar || i.ice || i.note) && <small>{[i.sugar, localizePreference(i.ice, english ? 'en' : 'vi'), i.note].filter(Boolean).join(' · ')}</small>}<small>{formatVnd(i.unitPrice)} / {english ? 'item' : 'món'}</small></div><CartQtyInput item={i} updateQuantity={updateQuantity} decreaseQuantity={decreaseQuantity} /><b style={{ minWidth: 90, textAlign: 'right' }}>{formatVnd(i.unitPrice * i.quantity)}</b><button className="round" aria-label={english ? 'Remove item' : 'Bỏ món'} onClick={() => confirmRemoveItem(i.key)}><Trash2 size={15} /></button></div>)}</div> : <div className="cart-empty"><h3>{english ? 'Your cart is empty' : 'Giỏ hàng đang trống'}</h3><p>{english ? 'Browse the menu to choose something delicious.' : 'Ghé thực đơn để chọn vài món ngon nhé.'}</p><button onClick={() => navigate('/menu')}>{english ? 'Browse menu' : 'Xem thực đơn'}</button></div>}
      </div>
      <aside><div className="cart"><div className="cart-title"><h3>{english ? 'Order summary' : 'Tóm tắt đơn'}</h3></div><div className="total"><span>{english ? 'Subtotal' : 'Tạm tính'}</span><b>{formatVnd(subtotal)}</b></div><button className="primary" disabled={!items.length} onClick={goCheckout}>{english ? 'Continue to checkout' : 'Tiến hành đặt món'}</button><button className="secondary" onClick={() => navigate('/menu')}>{english ? 'Add more items' : 'Chọn thêm món'}</button></div></aside>
    </div>
    {user && <section className="cart-order-history"><div className="cart-order-heading"><div><span>{english ? 'ORDER TRACKING' : 'THEO DÕI ĐƠN MUA'}</span><h2>{english ? 'Your orders' : 'Đơn hàng của bạn'}</h2></div></div><div className="cart-order-tabs">{orderTabs(english).map((item) => <button key={item.key} className={tab === item.key ? 'active' : ''} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>{visibleOrders.length ? <div className="order-grid">{visibleOrders.map((order) => <Link to={`/don-hang/${order.code}`} key={order.id} className="order-card"><div className="order-top"><b>#{order.code}</b><StatusPill status={order.status} /></div><h3>{formatVnd(order.total)}</h3><p>{order.table?.name || ORDER_TYPE_LABEL[order.orderType] || (english ? 'Takeaway' : 'Đặt mang đi')} · {formatDateTime(order.createdAt)}</p><span>{english ? 'View order details →' : 'Xem chi tiết đơn →'}</span></Link>)}</div> : <div className="cart-order-empty">{english ? 'There are no orders in this status.' : 'Chưa có đơn hàng thuộc trạng thái này.'}</div>}</section>}
    {showAuthPrompt && <AuthRequiredModal returnTo="/gio-hang" onClose={() => setShowAuthPrompt(false)} />}
  </div>;
}
