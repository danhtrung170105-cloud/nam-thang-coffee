import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Package, Plus, Search } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import StatusPill from '../../components/StatusPill';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatVnd, TABLE_STATUS_LABEL, ORDER_TYPE_LABEL } from '../../lib/format';

const NAV = [
  { to: '/nhan-vien', label: 'Sơ đồ bàn', icon: LayoutGrid, end: true },
  { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
];

const ACTIVE = new Set(['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);

export default function WaiterTables() {
  const [tables, setTables] = useState(null);
  const [orders, setOrders] = useState([]);
  const [query, setQuery] = useState('');
  const { push } = useToast();
  const navigate = useNavigate();

  const load = () => {
    api.get('/tables').then(setTables).catch(() => setTables([]));
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
  };

  useEffect(load, []);
  useRealtime('/topic/tables', load);
  useRealtime('/topic/orders', load);

  const activeOrderByTable = useMemo(() => {
    const map = {};
    orders.filter((o) => ACTIVE.has(o.status)).forEach((o) => {
      if (o.table) map[o.table.code] = o;
    });
    return map;
  }, [orders]);

  // Đơn mang về/giao hàng không gắn bàn nên không hiện trong sơ đồ bàn — liệt kê riêng để nhân viên không bỏ sót.
  const floatingOrders = useMemo(
    () => orders.filter((o) => !o.table && ACTIVE.has(o.status)),
    [orders]
  );

  const filteredTables = useMemo(() => {
    const list = tables || [];
    const term = query.trim().toLowerCase();
    if (!term) return list;
    return list.filter((t) => t.code.toLowerCase().includes(term) || t.name.toLowerCase().includes(term));
  }, [tables, query]);

  const serve = async (orderId) => {
    try {
      await api.patch(`/orders/${orderId}/status`, null, { value: 'SERVED' });
      push('Đã đánh dấu phục vụ xong', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    }
  };

  const freeTable = async (table) => {
    try {
      await api.patch(`/tables/${table.id}/status`, null, { value: 'AVAILABLE' });
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật bàn', 'error');
    }
  };

  return (
    <StaffShell navItems={NAV}>
      <div className="work-top">
        <div>
          <h1>Sơ đồ bàn</h1>
          <p>Theo dõi tình trạng bàn và hỗ trợ khách gọi món.</p>
        </div>
      </div>

      {tables !== null && tables.length > 0 && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm theo mã hoặc tên bàn..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {tables === null ? (
        <Loading />
      ) : filteredTables.length === 0 ? (
        <p className="empty">Không tìm thấy bàn phù hợp.</p>
      ) : (
        <div className="table-grid" style={{ marginTop: 24 }}>
          {filteredTables.map((t) => {
            const order = activeOrderByTable[t.code];
            return (
              <div className="dine-table" key={t.id}>
                <span className={`table-status ${t.status}`}>{TABLE_STATUS_LABEL[t.status]}</span>
                <h3>{t.name}</h3>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 12 }}>
                  Sức chứa {t.capacity} người
                </p>
                {order ? (
                  <>
                    <div className="row" style={{ padding: '8px 0' }}>
                      <div className="grow">
                        <b>#{order.code}</b>
                        <small>{formatVnd(order.total)}</small>
                      </div>
                      <StatusPill status={order.status} />
                    </div>
                    {order.status === 'READY' && (
                      <button className="btn dark" style={{ width: '100%', marginTop: 8 }} onClick={() => serve(order.id)}>
                        Đã phục vụ
                      </button>
                    )}
                    {order.status === 'SERVED' && (
                      <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                        Đang chờ thu ngân thanh toán.
                      </p>
                    )}
                    <button className="link-btn" style={{ display: 'block', marginTop: 8, fontSize: 12 }} onClick={() => navigate(`/don-hang/${order.code}`)}>
                      Xem chi tiết đơn
                    </button>
                  </>
                ) : t.status === 'AVAILABLE' ? (
                  <button className="btn dark" style={{ width: '100%' }} onClick={() => navigate(`/menu?table=${t.code}`)}>
                    <Plus size={14} /> Tạo đơn hộ khách
                  </button>
                ) : (
                  <button className="btn" style={{ width: '100%' }} onClick={() => freeTable(t)}>
                    Đặt lại trạng thái trống
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {floatingOrders.length > 0 && (
        <>
          <div className="work-heading" style={{ marginTop: 28 }}>
            Đơn mang về / giao hàng
          </div>
          <div className="admin-grid">
            {floatingOrders.map((order) => (
              <div className="panel" key={order.id}>
                <div className="row" style={{ padding: '0 0 8px' }}>
                  <div className="grow">
                    <b>#{order.code}</b> · {ORDER_TYPE_LABEL[order.orderType] || order.orderType}
                    <small style={{ display: 'block' }}>{formatVnd(order.total)}</small>
                  </div>
                  <StatusPill status={order.status} />
                </div>
                {order.customerName && <p style={{ margin: '4px 0' }}>{order.customerName}</p>}
                {order.customerPhone && <p style={{ margin: '4px 0' }}>ĐT: {order.customerPhone}</p>}
                {order.orderType === 'DELIVERY' && order.deliveryAddress && (
                  <p style={{ margin: '4px 0' }}>Địa chỉ: {order.deliveryAddress}</p>
                )}
                <p className="muted" style={{ fontSize: 12 }}>
                  {order.paymentStatus === 'PAID' ? 'Đã thanh toán online' : 'Thu tiền mặt khi trả/giao hàng'}
                </p>
                {order.status === 'READY' && (
                  <button className="btn dark" style={{ width: '100%', marginTop: 8 }} onClick={() => serve(order.id)}>
                    {order.orderType === 'DELIVERY' ? 'Đã giao xong' : 'Khách đã nhận hàng'}
                  </button>
                )}
                {order.status === 'SERVED' && (
                  <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                    {order.paymentStatus === 'PAID' ? 'Chờ thu ngân hoàn tất đơn.' : 'Đang chờ thu tiền và hoàn tất đơn.'}
                  </p>
                )}
                <button className="link-btn" style={{ display: 'block', marginTop: 8, fontSize: 12 }} onClick={() => navigate(`/don-hang/${order.code}`)}>
                  Xem chi tiết đơn
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </StaffShell>
  );
}
