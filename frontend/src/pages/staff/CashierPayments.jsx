import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Package, Receipt, Search, Wallet } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL } from '../../lib/format';

const NAV = [
  { to: '/thu-ngan', label: 'Thanh toán', icon: Receipt, end: true },
  { to: '/thu-ngan/ban', label: 'Phục vụ & bàn', icon: LayoutGrid, end: true },
  { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
];
const METHODS = [
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'QR', label: 'QR / Chuyển khoản' },
  { value: 'CARD', label: 'Thẻ' },
];

export default function CashierPayments() {
  const [orders, setOrders] = useState(null);
  const [methodByOrder, setMethodByOrder] = useState({});
  const [query, setQuery] = useState('');
  const { push } = useToast();

  const load = () => {
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
  };

  useEffect(load, []);
  useRealtime('/topic/orders', load);

  const allPending = useMemo(() => (orders || []).filter((o) => o.status === 'SERVED'), [orders]);
  const pending = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return allPending;
    return allPending.filter(
      (o) =>
        o.code.toLowerCase().includes(term) ||
        (o.customerPhone || '').toLowerCase().includes(term) ||
        (o.table?.name || '').toLowerCase().includes(term)
    );
  }, [allPending, query]);
  const todayCompleted = useMemo(() => {
    const today = new Date().toDateString();
    return (orders || []).filter((o) => o.status === 'COMPLETED' && new Date(o.createdAt).toDateString() === today);
  }, [orders]);
  const todayRevenue = todayCompleted.reduce((sum, o) => sum + Number(o.total), 0);

  const pay = async (order) => {
    const method = methodByOrder[order.id] || 'CASH';
    try {
      await api.post(`/orders/${order.id}/pay`, { method });
      push(`Đã thu ${formatVnd(order.total)} cho đơn #${order.code}`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể xác nhận thanh toán', 'error');
    }
  };

  if (orders === null) return <StaffShell navItems={NAV}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={NAV}>
      <div className="work-top">
        <div>
          <h1>Thanh toán</h1>
          <p>Xác nhận thanh toán cho các đơn đã phục vụ.</p>
        </div>
      </div>

      <div className="work-stats" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="stat">
          <span>ĐƠN CHỜ THANH TOÁN</span>
          <h2>{allPending.length}</h2>
        </div>
        <div className="stat">
          <span>DOANH THU HÔM NAY</span>
          <h2>{formatVnd(todayRevenue)}</h2>
          <em>{todayCompleted.length} đơn đã thu</em>
        </div>
      </div>

      {allPending.length > 0 && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm theo mã đơn, SĐT hoặc tên bàn..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      <div className="work-heading">
        <Wallet size={18} /> Chờ thanh toán
      </div>
      {pending.length === 0 ? (
        <p className="empty">{allPending.length === 0 ? 'Không có đơn nào chờ thanh toán.' : 'Không tìm thấy đơn phù hợp.'}</p>
      ) : (
        <div className="order-grid">
          {pending.map((o) => (
            <div className="order-card" key={o.id}>
              <div className="order-top">
                <h3 style={{ margin: 0 }}>
                  #{o.code} <small>{o.table?.name || ORDER_TYPE_LABEL[o.orderType] || ''}</small>
                </h3>
              </div>
              <p className="muted" style={{ fontSize: 11 }}>{formatDateTime(o.createdAt)}</p>
              {!o.table && (o.customerPhone || o.deliveryAddress) && (
                <p className="muted" style={{ fontSize: 11 }}>
                  {[o.customerPhone, o.deliveryAddress].filter(Boolean).join(' · ')}
                </p>
              )}
              {o.paymentStatus === 'PAID' && <p className="ok" style={{ fontSize: 11 }}>Đã thanh toán online — chỉ cần hoàn tất đơn.</p>}
              {o.items.map((i) => (
                <div className="order-line" key={i.id}>
                  <span>
                    {i.quantity} × {i.productName}
                  </span>
                  <span>{formatVnd(i.lineTotal)}</span>
                </div>
              ))}
              <div className="total" style={{ marginTop: 8 }}>
                <span>Tổng cộng</span>
                <b>{formatVnd(o.total)}</b>
              </div>
              {o.paymentStatus !== 'PAID' && (
                <div className="option-list" style={{ marginTop: 10 }}>
                  {METHODS.map((m) => (
                    <button
                      key={m.value}
                      className={`option-pill${(methodByOrder[o.id] || 'CASH') === m.value ? ' selected' : ''}`}
                      onClick={() => setMethodByOrder((prev) => ({ ...prev, [o.id]: m.value }))}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <footer>
                <button onClick={() => pay(o)}>{o.paymentStatus === 'PAID' ? 'Hoàn tất đơn' : 'Xác nhận thanh toán'}</button>
              </footer>
            </div>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
