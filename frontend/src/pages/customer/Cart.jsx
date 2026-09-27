import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { api } from '../../lib/api';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL } from '../../lib/format';
import StatusPill from '../../components/StatusPill';
import AuthRequiredModal from '../../components/AuthRequiredModal';
import { useConfirm } from '../../context/ConfirmContext';
import './cart-shop.css';

const orderTabs = [
  { key: 'ALL', label: 'Tất cả' }, { key: 'CONFIRMED', label: 'Chờ xác nhận' },
  { key: 'PREPARING', label: 'Đang xử lý' }, { key: 'READY', label: 'Sẵn sàng nhận' },
  { key: 'COMPLETED', label: 'Hoàn thành' }, { key: 'CANCELLED', label: 'Đã hủy' }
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
        onChange={(event) => setDraft(event.target.value)}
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
  const [orders, setOrders] = useState([]); const [tab, setTab] = useState('ALL');
  // An toàn hai lớp: món thêm vào giỏ đã bị chặn từ Thực đơn nếu chưa đăng ký, nhưng vẫn
  // kiểm tra lại ngay tại nút "Đặt món" phòng khi khách đăng xuất giữa chừng.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const goCheckout = () => { if (!user) { setShowAuthPrompt(true); return; } navigate('/thanh-toan'); };
  // Khi nhân sự mở giao diện khách, họ cũng phải xem được các đơn do chính tài khoản
  // đó tạo; chỉ khách vãng lai mới không có lịch sử theo tài khoản.
  useEffect(() => { if (user) api.get('/orders/mine').then(setOrders).catch(() => setOrders([])); else setOrders([]); }, [user]);
  const visibleOrders = useMemo(() => tab === 'ALL' ? orders : orders.filter((order) => order.status === tab), [orders, tab]);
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
        <div className="section-head"><h2>Giỏ hàng của bạn</h2></div>
        {items.length ? <div className="panel">{items.map((i) => <div className="row" key={i.key}><div className="grow"><b>{i.name}</b><small>{i.size ? `Size ${i.size}` : ''} {i.toppings?.length ? `· ${i.toppings.join(', ')}` : ''}</small>{(i.sugar || i.ice || i.note) && <small>{[i.sugar, i.ice, i.note].filter(Boolean).join(' · ')}</small>}<small>{formatVnd(i.unitPrice)} / món</small></div><CartQtyInput item={i} updateQuantity={updateQuantity} decreaseQuantity={decreaseQuantity} /><b style={{ minWidth: 90, textAlign: 'right' }}>{formatVnd(i.unitPrice * i.quantity)}</b><button className="round" onClick={() => confirmRemoveItem(i.key)}><Trash2 size={15} /></button></div>)}</div> : <div className="cart-empty"><h3>Giỏ hàng đang trống</h3><p>Ghé thực đơn để chọn vài món ngon nhé.</p><button onClick={() => navigate('/menu')}>Xem thực đơn</button></div>}
      </div>
      <aside><div className="cart"><div className="cart-title"><h3>Tóm tắt đơn</h3></div><div className="total"><span>Tạm tính</span><b>{formatVnd(subtotal)}</b></div><button className="primary" disabled={!items.length} onClick={goCheckout}>Tiến hành đặt món</button><button className="secondary" onClick={() => navigate('/menu')}>Chọn thêm món</button></div></aside>
    </div>
    {user && <section className="cart-order-history"><div className="cart-order-heading"><div><span>THEO DÕI ĐƠN MUA</span><h2>Đơn hàng của bạn</h2></div><p>Mọi trạng thái đơn được lưu tại đây, tách biệt với giỏ món bạn đang chọn.</p></div><div className="cart-order-tabs">{orderTabs.map((item) => <button key={item.key} className={tab === item.key ? 'active' : ''} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>{visibleOrders.length ? <div className="order-grid">{visibleOrders.map((order) => <Link to={`/don-hang/${order.code}`} key={order.id} className="order-card"><div className="order-top"><b>#{order.code}</b><StatusPill status={order.status} /></div><h3>{formatVnd(order.total)}</h3><p>{order.table?.name || ORDER_TYPE_LABEL[order.orderType] || 'Đặt mang đi'} · {formatDateTime(order.createdAt)}</p><span>Xem chi tiết đơn →</span></Link>)}</div> : <div className="cart-order-empty">Chưa có đơn hàng thuộc trạng thái này.</div>}</section>}
    {showAuthPrompt && <AuthRequiredModal returnTo="/gio-hang" onClose={() => setShowAuthPrompt(false)} />}
  </div>;
}
