import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Plus, Search } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import StatusPill from '../../components/StatusPill';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatVnd, TABLE_STATUS_LABEL, ORDER_TYPE_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';


const ACTIVE = new Set(['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);
// MỚI (đặt bàn theo khung giờ): những trạng thái đặt bàn còn cần nhân viên theo dõi/thao tác
// trên sơ đồ bàn — bỏ qua PENDING (chưa dùng ở luồng hiện tại), COMPLETED/CANCELLED/NO_SHOW
// (đã xong việc).
const RESERVATION_ACTIONABLE = new Set(['CONFIRMED', 'CHECKED_IN', 'USING']);
const today = () => new Date().toISOString().slice(0, 10);

// endTime từ server là chuỗi LocalDateTime "yyyy-MM-ddTHH:mm:ss", cắt trực tiếp HH:mm.
function formatHHmm(isoLike) {
  if (!isoLike || isoLike.length < 16) return '';
  return isoLike.slice(11, 16);
}

export default function WaiterTables() {
  const { user } = useAuth();
  const navItems = staffNavForRole(user?.role);
  const [tables, setTables] = useState(null);
  const [orders, setOrders] = useState(null);
  const [reservations, setReservations] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const { push } = useToast();
  const navigate = useNavigate();

  const load = async () => {
    try {
      const [nextTables, nextOrders, nextReservations] = await Promise.all([
        api.get('/tables'),
        api.get('/orders'),
        api.get('/reservations', { date: today() }),
      ]);
      // Chỉ thay toàn bộ màn hình sau khi đã có đủ dữ liệu bàn, đơn và đặt bàn.
      // Tránh việc hiện bàn là trống rồi một lát sau mới nhảy thành "đang sử dụng".
      setTables(nextTables);
      setOrders(nextOrders);
      setReservations(nextReservations);
      setLoadError('');
    } catch {
      setLoadError('Không thể tải đầy đủ tình trạng bàn và đơn hàng. Vui lòng thử lại.');
    }
  };

  useEffect(load, []);
  useRealtime('/topic/tables', load);
  useRealtime('/topic/orders', load);

  const activeOrderByTable = useMemo(() => {
    const map = {};
    (orders || []).filter((o) => ACTIVE.has(o.status)).forEach((o) => {
      if (o.table) map[o.table.code] = o;
    });
    return map;
  }, [orders]);

  // Đơn mang về/giao hàng không gắn bàn nên không hiện trong sơ đồ bàn — liệt kê riêng để nhân viên không bỏ sót.
  const floatingOrders = useMemo(
    () => (orders || []).filter((o) => !o.table && ACTIVE.has(o.status)),
    [orders]
  );

  // MỚI: mỗi bàn có thể có nhiều lượt đặt trong ngày (không trùng giờ) — chỉ cần hiện lượt
  // gần nhất cần nhân viên chú ý (đang dùng, hoặc lượt sắp tới còn chờ khách tới) để không rối.
  const reservationByTableId = useMemo(() => {
    const map = {};
    (reservations || [])
      .filter((r) => RESERVATION_ACTIONABLE.has(r.status))
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
      .forEach((r) => {
        if (!map[r.tableId]) map[r.tableId] = r;
      });
    return map;
  }, [reservations]);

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
      push(`${table.name} đã sẵn sàng nhận khách mới`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật bàn', 'error');
    }
  };

  const checkInReservation = async (reservation) => {
    try {
      await api.post(`/reservations/${reservation.code}/check-in`);
      push(`Đã check-in khách ${reservation.name}`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể check-in', 'error');
    }
  };

  const noShowReservation = async (reservation) => {
    if (!window.confirm(`Xác nhận hủy đặt bàn ${reservation.tableName} vì khách ${reservation.name} không đến?`)) return;
    try {
      await api.post(`/reservations/${reservation.code}/no-show`);
      push('Đã hủy đặt bàn do khách không đến', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    }
  };

  const completeReservation = async (reservation, order) => {
    if (order) {
      push(`Bàn đang có đơn #${order.code}. Hãy xử lý đơn trước khi giải phóng bàn.`, 'error');
      return;
    }
    if (!window.confirm(`Xác nhận khách ${reservation.name} đã rời sớm? Bàn sẽ được chuyển sang trống để nhận khách mới ngay.`)) return;
    try {
      await api.post(`/reservations/${reservation.code}/complete`);
      await api.patch(`/tables/${reservation.tableId}/status`, null, { value: 'AVAILABLE' });
      push('Đã kết thúc lượt dùng bàn và mở bàn cho khách mới', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể hoàn tất', 'error');
    }
  };

  const cancelUnstartedOrderAndFreeTable = async (order) => {
    if (!window.confirm(`Xác nhận hủy đơn #${order.code}? Các món chưa pha sẽ bị hủy và bàn được chuyển sang trống ngay.`)) return;
    try {
      await api.patch(`/orders/${order.id}/status`, null, { value: 'CANCELLED' });
      push(`Đã hủy đơn #${order.code} và giải phóng bàn`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể hủy đơn', 'error');
    }
  };

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Phục vụ & bàn</h1>
          <p>Thu ngân theo dõi tình trạng bàn, phục vụ món và hỗ trợ khách gọi món.</p>
        </div>
      </div>

      {tables !== null && orders !== null && reservations !== null && tables.length > 0 && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm theo mã hoặc tên bàn..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {loadError && tables === null ? (
        <div className="empty">
          <p>{loadError}</p>
          <button className="btn dark" onClick={load}>Tải lại</button>
        </div>
      ) : tables === null || orders === null || reservations === null ? (
        <Loading />
      ) : filteredTables.length === 0 ? (
        <p className="empty">Không tìm thấy bàn phù hợp.</p>
      ) : (
        <div className="table-grid" style={{ marginTop: 24 }}>
          {filteredTables.map((t) => {
            const order = activeOrderByTable[t.code];
            const reservation = reservationByTableId[t.id];
            const reminderDue = reservation?.status === 'USING' && reservation.reminderSent;
            const arrivalAttentionDue = reservation?.status === 'CONFIRMED' && reservation.arrivalAttentionSent;
            return (
              <div className={`dine-table${reminderDue ? ' table-reminder-due' : ''}`} key={t.id}>
                <span className={`table-status ${t.status}`}>{TABLE_STATUS_LABEL[t.status]}</span>
                <h3>{t.name}</h3>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 12 }}>
                  Sức chứa {t.capacity} người
                </p>

                {reservation && reservation.status === 'CONFIRMED' && (
                  <div className="table-reservation-info">
                    {arrivalAttentionDue && (
                      <p className="reservation-reminder-badge">
                        <AlertTriangle size={12} /> Quá 15 phút chưa đến — thu ngân cần xác nhận
                      </p>
                    )}
                    <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>
                      Đặt bàn {reservation.time} · {reservation.name} · {reservation.guests} khách
                    </p>
                    <div className="table-reservation-actions">
                      <button className="btn dark" onClick={() => checkInReservation(reservation)}>
                        Khách đã đến
                      </button>
                      {arrivalAttentionDue && (
                        <button className="btn" onClick={() => noShowReservation(reservation)}>
                          Hủy do không đến
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {reservation && reservation.status === 'USING' && (
                  <div className="table-reservation-info">
                    {reminderDue && (
                      <p className="reservation-reminder-badge">
                        <AlertTriangle size={12} /> Sắp hết giờ lúc {formatHHmm(reservation.endTime)}
                      </p>
                    )}
                    <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>
                      {reservation.name} đang dùng bàn đến {formatHHmm(reservation.endTime)}
                    </p>
                    <button className="btn dark" style={{ width: '100%' }} onClick={() => completeReservation(reservation, order)}>
                      Khách đã rời — Hoàn tất
                    </button>
                  </div>
                )}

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
                        Đang chờ thu ngân thanh toán. Sau khi hoàn tất, bàn sẽ chuyển sang “Đang dọn dẹp” để đặt lại.
                      </p>
                    )}
                    {order.status !== 'SERVED' && (
                      <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                        Đơn đang được xử lý — chưa thể đặt lại bàn.
                      </p>
                    )}
                    {order.status === 'CONFIRMED' && (
                      <button className="btn" style={{ width: '100%', marginTop: 8 }} onClick={() => cancelUnstartedOrderAndFreeTable(order)}>
                        Khách rời sớm — hủy đơn & đặt lại bàn
                      </button>
                    )}
                    <button className="link-btn" style={{ display: 'block', marginTop: 8, fontSize: 12 }} onClick={() => navigate(`/don-hang/${order.code}`)}>
                      Xem chi tiết đơn
                    </button>
                  </>
                ) : t.status === 'AVAILABLE' ? (
                  <button className="btn dark" style={{ width: '100%' }} onClick={() => navigate(`/menu?table=${t.code}`)}>
                    <Plus size={14} /> Tạo đơn hộ khách
                  </button>
                ) : !reservation ? (
                  <button className="btn" style={{ width: '100%' }} onClick={() => freeTable(t)}>
                    {t.status === 'CLEANING' ? 'Đặt lại bàn — sẵn sàng đón khách' : 'Đặt lại trạng thái trống'}
                  </button>
                ) : null}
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
