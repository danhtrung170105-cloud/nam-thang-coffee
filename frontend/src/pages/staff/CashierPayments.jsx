import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Search, Wallet, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import ItemPreferences from '../../components/ItemPreferences';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatVnd, isTodayVN, ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL, STATUS_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';
import './cashier-payments.css';

// Nhãn lấy từ PAYMENT_METHOD_LABEL dùng chung (lib/format.js) để luôn khớp chữ với
// trang theo dõi đơn của khách và phiếu in ở pha chế.
const METHODS = ['CASH', 'QR', 'CARD'].map((value) => ({ value, label: PAYMENT_METHOD_LABEL[value] }));

const ONLINE_METHODS = new Set(['VNPAY', 'QR', 'CARD']);

function paymentMethodLabel(order) {
  const method = order.paymentMethod || order.payment?.method;
  return PAYMENT_METHOD_LABEL[method] || 'Thanh toán online';
}

function orderMatches(order, term) {
  if (!term) return true;
  return [order.code, order.customerPhone, order.table?.name, order.customerName]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(term));
}

function OrderSummary({ order }) {
  return (
    <>
      <div className="order-top">
        <h3 style={{ margin: 0 }}>
          #{order.code} <small>{order.table?.name || ORDER_TYPE_LABEL[order.orderType] || ''}</small>
        </h3>
        <small className="muted">{STATUS_LABEL[order.status] || order.status}</small>
      </div>
      <p className="muted" style={{ fontSize: 11 }}>{formatDateTime(order.createdAt)}</p>
      {!order.table && (order.customerPhone || order.deliveryAddress) && (
        <p className="muted" style={{ fontSize: 11 }}>
          {[order.customerPhone, order.deliveryAddress].filter(Boolean).join(' · ')}
        </p>
      )}
      {(Array.isArray(order.items) ? order.items : []).map((item) => (
        <div className="order-line" key={item.id}>
          <span>{item.quantity} × {item.productName}<ItemPreferences item={item} /></span>
          <span>{formatVnd(item.lineTotal)}</span>
        </div>
      ))}
      <div className="total" style={{ marginTop: 8 }}>
        <span>Tổng cộng</span>
        <b>{formatVnd(order.total)}</b>
      </div>
    </>
  );
}

function PaymentLane({ icon: Icon, title, count, tone, children }) {
  return <section className={`cashier-lane is-${tone}`}>
    <div className="cashier-lane-head">
      <span className="cashier-lane-icon"><Icon size={18} /></span>
      <h2>{title}</h2>
      <b>{count}</b>
    </div>
    <div className="cashier-lane-list">{children}</div>
  </section>;
}

export default function CashierPayments() {
  const { user } = useAuth();
  const navItems = staffNavForRole(user?.role);
  const [orders, setOrders] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [methodByOrder, setMethodByOrder] = useState({});
  const [query, setQuery] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState(null);
  const { push } = useToast();

  const load = () => api.get('/orders')
    .then((result) => {
      setOrders(Array.isArray(result) ? result : []);
      setLoadError('');
    })
    .catch((error) => {
      setOrders([]);
      setLoadError(error.message || 'Không thể tải danh sách thanh toán.');
    });

  useEffect(() => {
    load();
    const intervalId = window.setInterval(load, 15000);
    return () => window.clearInterval(intervalId);
  }, []);
  useRealtime('/topic/orders', load);

  const activeOrders = useMemo(
    () => (orders || []).filter((order) => !['CANCELLED', 'COMPLETED'].includes(order.status)),
    [orders]
  );
  // FIX (pha chế báo "Sẵn sàng phục vụ" nhưng thu ngân không thấy đơn cần thu): đơn
  // TAKEAWAY/DELIVERY không có bàn nên không ai bấm "Đã phục vụ" được (WaiterTables chỉ
  // quản lý đơn có bàn) — đơn cứ đứng ở READY mãi, không bao giờ lên SERVED để hiện ở đây.
  // Với đơn không có bàn, coi READY (đã pha xong, chờ khách tới lấy) cũng là đơn cần thu
  // tại quầy luôn; bấm "Xác nhận thanh toán" sẽ tự chuyển sang SERVED rồi thu tiền (xem pay()).
  const cashPending = useMemo(
    () => activeOrders.filter((order) =>
      (order.table || order.status === 'SERVED' || order.status === 'READY')
      && order.paymentStatus !== 'PAID'
      && !ONLINE_METHODS.has(order.paymentMethod)),
    [activeOrders]
  );
  // MỚI (chỉ hiện đơn trong ngày): trước đây giữ nguyên đơn PAID-chưa-hoàn-tất vô thời hạn —
  // đơn nào lỡ không ai bấm "Hoàn tất đơn" sẽ nằm lì nhiều ngày, làm rối màn hình thu ngân
  // giống hệt vấn đề ở "Sẵn sàng phục vụ" bên pha chế. Chỉ hiện đơn tạo trong hôm nay.
  const paidAwaitingCompletion = useMemo(
    () => activeOrders.filter((order) => order.paymentStatus === 'PAID' && isTodayVN(order.createdAt)),
    [activeOrders]
  );
  const paidToday = useMemo(() => {
    const now = new Date();
    return (orders || []).filter((order) => {
      const createdAt = new Date(order.createdAt);
      return order.paymentStatus === 'PAID' && order.status !== 'CANCELLED'
        && createdAt.getFullYear() === now.getFullYear()
        && createdAt.getMonth() === now.getMonth()
        && createdAt.getDate() === now.getDate();
    });
  }, [orders]);
  const todayRevenue = paidToday.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const completedToday = useMemo(
    () => paidToday.filter((order) => order.status === 'COMPLETED'),
    [paidToday]
  );
  const term = query.trim().toLowerCase();
  const filterForSearch = (list) => list.filter((order) => orderMatches(order, term));

  const pay = async (order) => {
    const method = methodByOrder[order.id] || 'CASH';
    setProcessingOrderId(order.id);
    try {
      // Đơn mang về/giao hàng còn ở READY (chưa ai xác nhận đã giao) — API /pay chỉ nhận
      // đơn SERVED, nên tự chuyển trạng thái trước khi thu tiền: với đơn tại quầy, thu tiền
      // chính là lúc khách nhận hàng nên gộp làm một thao tác cho nhân viên.
      if (order.status === 'READY' && !order.table) {
        await api.patch(`/orders/${order.id}/status`, null, { value: 'SERVED' });
      }
      await api.post(`/orders/${order.id}/pay`, { method });
      push(order.paymentStatus === 'PAID' ? `Đã hoàn tất đơn #${order.code}` : `Đã thu ${formatVnd(order.total)} cho đơn #${order.code}`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể xác nhận thanh toán', 'error');
    } finally {
      setProcessingOrderId(null);
    }
  };

  if (orders === null) return <StaffShell navItems={navItems}><Loading /></StaffShell>;

  const searchedCash = filterForSearch(cashPending);
  const searchedPaid = filterForSearch(paidAwaitingCompletion);
  const searchedCompleted = filterForSearch(completedToday);
  const hasOrders = cashPending.length + paidAwaitingCompletion.length + completedToday.length > 0;

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Thanh toán</h1>
        </div>
      </div>

      {loadError && <div className="empty" style={{ marginTop: 18 }}>
        <p>{loadError}</p>
        <button className="btn dark" onClick={load}>Tải lại</button>
      </div>}

      <div className="work-stats work-stats-2">
        <div className="stat"><span>Cần thu tại quầy</span><h2>{cashPending.length}</h2></div>
        <div className="stat"><span>Đã thu hôm nay</span><h2>{formatVnd(todayRevenue)}</h2><em>{paidToday.length} đơn đã nhận tiền</em></div>
      </div>

      {hasOrders && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm theo mã đơn, SĐT hoặc tên bàn..." value={query} onChange={(event) => setQuery(event.target.value)} />{query && (
  <button type="button" className="input-clear-btn" onClick={() => setQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
    <X size={13} />
  </button>
)}
        </div>
      )}

      <div className="cashier-columns">
      <PaymentLane icon={Wallet} title="Cần thu tại quầy" count={cashPending.length} tone="pending">
      {searchedCash.length === 0 ? <div className="cashier-empty">{cashPending.length === 0 ? 'Chưa có đơn cần thu' : 'Không tìm thấy đơn phù hợp'}</div> : (
        <div className="order-grid">
          {searchedCash.map((order) => (
            <div className="order-card" key={order.id}>
              <OrderSummary order={order} />
              {order.status === 'READY' && (
                <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Đã pha xong, đang chờ khách tới lấy tại quầy.</p>
              )}
              <div className="option-list" style={{ marginTop: 10 }}>
                {METHODS.map((method) => <button key={method.value} className={`option-pill${(methodByOrder[order.id] || 'CASH') === method.value ? ' selected' : ''}`} onClick={() => setMethodByOrder((previous) => ({ ...previous, [order.id]: method.value }))} disabled={processingOrderId === order.id}>{method.label}</button>)}
              </div>
              <footer><button onClick={() => pay(order)} disabled={processingOrderId === order.id}>{processingOrderId === order.id ? 'Đang xác nhận…' : order.status === 'READY' ? 'Khách đã nhận — xác nhận thanh toán' : order.table && !['READY', 'SERVED'].includes(order.status) ? 'Thu tiền trước' : 'Xác nhận thanh toán'}</button></footer>
            </div>
          ))}
        </div>
      )}
      </PaymentLane>

      <PaymentLane icon={Clock3} title="Đã thanh toán" count={paidAwaitingCompletion.length} tone="serving">
      {searchedPaid.length === 0 ? <div className="cashier-empty">{paidAwaitingCompletion.length === 0 ? 'Chưa có đơn đang phục vụ' : 'Không tìm thấy đơn phù hợp'}</div> : (
        <div className="order-grid">
          {searchedPaid.map((order) => (
            <div className="order-card" key={order.id}>
              <OrderSummary order={order} />
              <p className="ok" style={{ fontSize: 12, marginTop: 12 }}>Đã nhận tiền qua {paymentMethodLabel(order)}.</p>
              {order.status === 'SERVED' ? <footer><button onClick={() => pay(order)} disabled={processingOrderId === order.id}>{processingOrderId === order.id ? 'Đang hoàn tất…' : 'Hoàn tất đơn'}</button></footer> : <p className="muted" style={{ fontSize: 12 }}>Đơn đang {String(STATUS_LABEL[order.status] || order.status).toLowerCase()}; chưa cần thao tác thu ngân.</p>}
            </div>
          ))}
        </div>
      )}
      </PaymentLane>

      <PaymentLane icon={CheckCircle2} title="Hoàn tất hôm nay" count={completedToday.length} tone="completed">
      {searchedCompleted.length === 0 ? <div className="cashier-empty">{completedToday.length === 0 ? 'Chưa có đơn hoàn tất' : 'Không tìm thấy đơn phù hợp'}</div> : (
        <div className="order-grid">
          {searchedCompleted.map((order) => (
            <div className="order-card" key={order.id}>
              <OrderSummary order={order} />
              <p className="ok" style={{ fontSize: 12, marginTop: 12 }}>Đã thu qua {paymentMethodLabel(order)} và hoàn tất đơn.</p>
            </div>
          ))}
        </div>
      )}
      </PaymentLane>
      </div>
    </StaffShell>
  );
}
