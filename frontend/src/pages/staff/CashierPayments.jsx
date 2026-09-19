import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Search, Wallet } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL, STATUS_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';

const METHODS = [
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'QR', label: 'QR / Chuyển khoản' },
  { value: 'CARD', label: 'Thẻ' },
];

const ONLINE_METHODS = new Set(['VNPAY', 'MOMO', 'ZALOPAY', 'QR', 'CARD']);

function paymentMethodLabel(order) {
  const method = order.paymentMethod || order.payment?.method;
  return ({ VNPAY: 'VNPay', MOMO: 'MoMo', ZALOPAY: 'ZaloPay', QR: 'QR / Chuyển khoản', CARD: 'Thẻ', CASH: 'Tiền mặt' })[method] || 'Thanh toán online';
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
      {order.items.map((item) => (
        <div className="order-line" key={item.id}>
          <span>{item.quantity} × {item.productName}</span>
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

export default function CashierPayments() {
  const { user } = useAuth();
  const navItems = staffNavForRole(user?.role);
  const [orders, setOrders] = useState(null);
  const [methodByOrder, setMethodByOrder] = useState({});
  const [query, setQuery] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState(null);
  const { push } = useToast();

  const load = () => api.get('/orders').then(setOrders).catch(() => setOrders([]));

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
  const cashPending = useMemo(
    () => activeOrders.filter((order) => order.status === 'SERVED' && order.paymentStatus !== 'PAID' && !ONLINE_METHODS.has(order.paymentMethod)),
    [activeOrders]
  );
  const gatewayPending = useMemo(
    () => activeOrders.filter((order) => order.paymentStatus !== 'PAID' && ONLINE_METHODS.has(order.paymentMethod)),
    [activeOrders]
  );
  const paidAwaitingCompletion = useMemo(
    () => activeOrders.filter((order) => order.paymentStatus === 'PAID'),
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
  const searchedGateway = filterForSearch(gatewayPending);
  const searchedPaid = filterForSearch(paidAwaitingCompletion);
  const searchedCompleted = filterForSearch(completedToday);
  const hasOrders = cashPending.length + gatewayPending.length + paidAwaitingCompletion.length + completedToday.length > 0;

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Thanh toán</h1>
          <p>Theo dõi đầy đủ đơn cần thu, đơn chờ cổng thanh toán và khoản đã thu.</p>
        </div>
      </div>

      <div className="work-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="stat"><span>CẦN THU TẠI QUẦY</span><h2>{cashPending.length}</h2></div>
        <div className="stat"><span>CHỜ CỔNG THANH TOÁN</span><h2>{gatewayPending.length}</h2></div>
        <div className="stat"><span>ĐÃ THU HÔM NAY</span><h2>{formatVnd(todayRevenue)}</h2><em>{paidToday.length} đơn đã nhận tiền</em></div>
      </div>

      {hasOrders && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm theo mã đơn, SĐT hoặc tên bàn..." value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      )}

      <div className="work-heading"><Wallet size={18} /> Cần thu tại quầy <small>{cashPending.length}</small></div>
      {searchedCash.length === 0 ? <p className="empty">{cashPending.length === 0 ? 'Không có đơn tiền mặt nào đang chờ thu.' : 'Không tìm thấy đơn phù hợp.'}</p> : (
        <div className="order-grid">
          {searchedCash.map((order) => (
            <div className="order-card" key={order.id}>
              <OrderSummary order={order} />
              <div className="option-list" style={{ marginTop: 10 }}>
                {METHODS.map((method) => <button key={method.value} className={`option-pill${(methodByOrder[order.id] || 'CASH') === method.value ? ' selected' : ''}`} onClick={() => setMethodByOrder((previous) => ({ ...previous, [order.id]: method.value }))} disabled={processingOrderId === order.id}>{method.label}</button>)}
              </div>
              <footer><button onClick={() => pay(order)} disabled={processingOrderId === order.id}>{processingOrderId === order.id ? 'Đang xác nhận…' : 'Xác nhận thanh toán'}</button></footer>
            </div>
          ))}
        </div>
      )}

      <div className="work-heading"><Clock3 size={18} /> Chờ thanh toán online <small>{gatewayPending.length}</small></div>
      {searchedGateway.length === 0 ? <p className="empty">{gatewayPending.length === 0 ? 'Không có đơn nào đang chờ phản hồi từ cổng thanh toán.' : 'Không tìm thấy đơn phù hợp.'}</p> : (
        <div className="order-grid">
          {searchedGateway.map((order) => <div className="order-card" key={order.id}><OrderSummary order={order} /><p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Đang chờ khách hoàn tất qua {paymentMethodLabel(order)}. Trạng thái sẽ tự cập nhật khi cổng phản hồi.</p></div>)}
        </div>
      )}

      <div className="work-heading"><CheckCircle2 size={18} /> Đã thanh toán, đang phục vụ <small>{paidAwaitingCompletion.length}</small></div>
      {searchedPaid.length === 0 ? <p className="empty">{paidAwaitingCompletion.length === 0 ? 'Chưa có đơn đã thanh toán nào cần theo dõi.' : 'Không tìm thấy đơn phù hợp.'}</p> : (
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

      <div className="work-heading"><CheckCircle2 size={18} /> Đã hoàn tất hôm nay <small>{completedToday.length}</small></div>
      {searchedCompleted.length === 0 ? <p className="empty">{completedToday.length === 0 ? 'Chưa có đơn nào được hoàn tất hôm nay.' : 'Không tìm thấy đơn phù hợp.'}</p> : (
        <div className="order-grid">
          {searchedCompleted.map((order) => (
            <div className="order-card" key={order.id}>
              <OrderSummary order={order} />
              <p className="ok" style={{ fontSize: 12, marginTop: 12 }}>Đã thu qua {paymentMethodLabel(order)} và hoàn tất đơn.</p>
            </div>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
