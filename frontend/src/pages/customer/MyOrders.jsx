import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL, pointsForOrderTotal } from '../../lib/format';
import Loading from '../../components/Loading';
import StatusPill from '../../components/StatusPill';

const ACTIVE_STATUSES = ['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'];

const TABS = [
  { key: 'active', label: 'Đang xử lý', match: (o) => ACTIVE_STATUSES.includes(o.status) },
  { key: 'completed', label: 'Đã hoàn tất', match: (o) => o.status === 'COMPLETED' },
  { key: 'cancelled', label: 'Đã huỷ', match: (o) => o.status === 'CANCELLED' },
];

export default function MyOrders() {
  const [orders, setOrders] = useState(null);
  const [tab, setTab] = useState('active');

  useEffect(() => {
    api
      .get('/orders/mine')
      .then(setOrders)
      .catch(() => setOrders([]));
  }, []);

  const grouped = useMemo(() => {
    if (!orders) return {};
    return Object.fromEntries(TABS.map((t) => [t.key, orders.filter(t.match)]));
  }, [orders]);

  useEffect(() => {
    if (!orders) return;
    if (grouped.active?.length) setTab('active');
    else if (grouped.completed?.length) setTab('completed');
  }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps

  if (orders === null) return <Loading />;

  const visible = grouped[tab] || [];

  return (
    <div>
      <div className="section-head">
        <h2>Đơn hàng của tôi</h2>
      </div>

      {orders.length === 0 ? (
        <p className="empty">Bạn chưa có đơn hàng nào. Ghé thực đơn để đặt món đầu tiên nhé!</p>
      ) : (
        <>
          <div className="order-tabs">
            {TABS.map((t) => (
              <button key={t.key} className={tab === t.key ? 'selected' : ''} onClick={() => setTab(t.key)}>
                {t.label}
                <span>{grouped[t.key]?.length || 0}</span>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="empty">Không có đơn nào ở mục này.</p>
          ) : (
            <div className="order-grid">
              {visible.map((o) => {
                const earned = o.status === 'COMPLETED' ? pointsForOrderTotal(o.total) : 0;
                return (
                  <Link to={`/don-hang/${o.code}`} key={o.id} className="order-card" style={{ display: 'block' }}>
                    <div className="order-top">
                      <b>#{o.code}</b>
                      <StatusPill status={o.status} />
                    </div>
                    <h3>{formatVnd(o.total)}</h3>
                    <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                      {o.table ? o.table.name : ORDER_TYPE_LABEL[o.orderType] || o.orderType} · {formatDateTime(o.createdAt)}
                    </p>
                    {earned > 0 && (
                      <p className="muted" style={{ margin: '6px 0 0', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4, color: '#8a6a45' }}>
                        <Gift size={11} /> +{earned} điểm
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
