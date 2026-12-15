import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { formatDateTime, formatVnd, ORDER_TYPE_LABEL, pointsForOrderTotal } from '../../lib/format';
import Loading from '../../components/Loading';
import StatusPill from '../../components/StatusPill';
import { useLanguage } from '../../lib/useLanguage';

const ACTIVE_STATUSES = ['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'];

const tabs = (english) => [
  { key: 'active', label: english ? 'In progress' : 'Đang xử lý', match: (o) => ACTIVE_STATUSES.includes(o.status) },
  { key: 'completed', label: english ? 'Completed' : 'Đã hoàn tất', match: (o) => o.status === 'COMPLETED' },
  { key: 'cancelled', label: english ? 'Cancelled' : 'Đã huỷ', match: (o) => o.status === 'CANCELLED' },
];

export default function MyOrders() {
  const [orders, setOrders] = useState(null);
  const [tab, setTab] = useState('active');
  const english = useLanguage() === 'en';

  useEffect(() => {
    api
      .get('/orders/mine')
      .then(setOrders)
      .catch(() => setOrders([]));
  }, []);

  // Đồng bộ danh sách đơn của khách ngay khi pha chế, thu ngân hoặc cổng thanh toán
  // cập nhật trạng thái. Màn hình nhân viên đã dùng cùng topic này; tải lại từ endpoint
  // /orders/mine giữ đúng phạm vi đơn thuộc tài khoản hiện tại thay vì tin payload broadcast.
  useRealtime('/topic/orders', () => {
    api
      .get('/orders/mine')
      .then(setOrders)
      .catch(() => {});
  });

  const grouped = useMemo(() => {
    if (!orders) return {};
    return Object.fromEntries(tabs(english).map((t) => [t.key, orders.filter(t.match)]));
  }, [orders, english]);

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
        <h2>{english ? 'My orders' : 'Đơn hàng của tôi'}</h2>
      </div>

      {orders.length === 0 ? (
        <p className="empty">{english ? 'You have not placed an order yet. Browse the menu to place your first one.' : 'Bạn chưa có đơn hàng nào. Ghé thực đơn để đặt món đầu tiên nhé!'}</p>
      ) : (
        <>
          <div className="order-tabs">
            {tabs(english).map((t) => (
              <button key={t.key} className={tab === t.key ? 'selected' : ''} onClick={() => setTab(t.key)}>
                {t.label}
                <span>{grouped[t.key]?.length || 0}</span>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="empty">{english ? 'There are no orders in this section.' : 'Không có đơn nào ở mục này.'}</p>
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
                        <Gift size={11} /> +{earned} {english ? 'points' : 'điểm'}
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
