import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Package, Search } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, ORDER_TYPE_LABEL } from '../../lib/format';

const NAV = [
  { to: '/pha-che', label: 'Hàng chờ pha chế', icon: ClipboardList, end: true },
  { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
];

const COLUMNS = [
  { status: 'CONFIRMED', title: 'Chờ pha chế', action: 'PREPARING', actionLabel: 'Bắt đầu pha chế' },
  { status: 'PREPARING', title: 'Đang pha chế', action: 'READY', actionLabel: 'Hoàn thành' },
  { status: 'READY', title: 'Sẵn sàng phục vụ', action: null, actionLabel: null },
];

export default function BaristaQueue() {
  const [orders, setOrders] = useState(null);
  const [query, setQuery] = useState('');
  const { push } = useToast();

  const load = () => {
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
  };

  useEffect(load, []);
  useRealtime('/topic/kitchen', load);

  const grouped = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = (o) =>
      !term ||
      o.code.toLowerCase().includes(term) ||
      (o.items || []).some((i) => i.productName.toLowerCase().includes(term));
    const g = { CONFIRMED: [], PREPARING: [], READY: [] };
    (orders || []).forEach((o) => {
      if (g[o.status] && matches(o)) g[o.status].push(o);
    });
    return g;
  }, [orders, query]);

  const advance = async (orderId, status) => {
    try {
      await api.patch(`/orders/${orderId}/status`, null, { value: status });
      push(status === 'PREPARING' ? 'Bắt đầu pha chế' : 'Món đã sẵn sàng', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    }
  };

  if (orders === null) return <StaffShell navItems={NAV}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={NAV}>
      <div className="work-top">
        <div>
          <h1>Hàng chờ pha chế</h1>
          <p>Realtime — đơn mới từ khách sẽ tự động hiện ở đây.</p>
        </div>
      </div>

      <div className="list-search" style={{ marginTop: 18 }}>
        <Search size={15} />
        <input placeholder="Tìm theo mã đơn hoặc tên món..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 24, alignItems: 'start' }}>
        {COLUMNS.map((col) => (
          <div key={col.status}>
            <div className="work-heading">
              {col.title} <span>{grouped[col.status].length}</span>
            </div>
            <div style={{ display: 'grid', gap: 14 }}>
              {grouped[col.status].length === 0 && <p className="empty">Không có đơn</p>}
              {grouped[col.status].map((o) => (
                <div className="order-card" key={o.id}>
                  <div className="order-top">
                    <h3 style={{ margin: 0 }}>
                      #{o.code} <small>{o.table?.name || ORDER_TYPE_LABEL[o.orderType] || ''}</small>
                    </h3>
                  </div>
                  <p className="muted" style={{ fontSize: 11, margin: '4px 0 8px' }}>
                    {formatDateTime(o.createdAt)}
                  </p>
                  {o.items.map((i) => (
                    <div className="order-line" key={i.id}>
                      <span>
                        {i.quantity} × {i.productName} {i.size ? `(${i.size})` : ''}
                      </span>
                      <span className="meta">{i.toppings || ''}</span>
                    </div>
                  ))}
                  {o.note && <p className="warning" style={{ fontSize: 12, marginTop: 8 }}>Ghi chú: {o.note}</p>}
                  {col.action && (
                    <footer>
                      <button onClick={() => advance(o.id, col.action)}>{col.actionLabel}</button>
                    </footer>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </StaffShell>
  );
}
