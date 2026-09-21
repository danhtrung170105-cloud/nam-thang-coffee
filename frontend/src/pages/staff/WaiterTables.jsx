import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, LoaderCircle, Plus, Search } from 'lucide-react';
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
  const [busyAction, setBusyAction] = useState(null);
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
  // FIX (đơn "Uống tại quán" bị lạc vào đây): trước đây lọc theo "!o.table" — nhưng đơn tại
  // bàn (DINE_IN) sau khi bị "Đặt lại bàn" (release, xem releaseTable()) cũng có table=null,
  // nên lọt vào đây với nút "Khách đã nhận hàng" sai nghiệp vụ. Đơn DINE_IN không bàn thì
  // KHÔNG hiện ở đây — theo dõi tiếp qua "Xem chi tiết đơn" hoặc trang Thanh toán.
  const floatingOrders = useMemo(
    () => (orders || []).filter((o) => o.orderType !== 'DINE_IN' && ACTIVE.has(o.status)),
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

  const runAction = async (actionKey, action) => {
    if (busyAction) return;
    setBusyAction(actionKey);
    try {
      await action();
    } finally {
      setBusyAction(null);
    }
  };

  const serve = async (orderId) => runAction(`serve:${orderId}`, async () => {
    try {
      await api.patch(`/orders/${orderId}/status`, null, { value: 'SERVED' });
      push('Đã đánh dấu phục vụ xong', 'success');
      await load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    }
  });

  const freeTable = async (table) => {
    if (!window.confirm(`Đặt lại ${table.name} về trạng thái trống? Hóa đơn hiện có sẽ được giữ nguyên để tiếp tục theo dõi/thanh toán.`)) return;
    return runAction(`reset:${table.id}`, async () => {
      try {
        await api.patch(`/tables/${table.id}/status`, null, { value: 'AVAILABLE' });
        push(`${table.name} đã sẵn sàng nhận khách mới`, 'success');
        await load();
      } catch (err) {
        push(err.message || 'Không thể cập nhật bàn', 'error');
      }
    });
  };

  // FIX (bấm "Đặt lại bàn" nhưng thẻ vẫn hiện đơn cũ mãi): dùng cho thẻ bàn đang hiện 1 đơn
  // chưa thanh toán dù bàn đã ở trạng thái Trống (vd sau khi bàn được đặt lại 1 lần mà đơn
  // vẫn còn treo) — freeTable() ở trên chỉ đổi status, nếu bàn đã sẵn Trống thì coi như không
  // làm gì. release() gọi endpoint mới: vừa đặt bàn về trống, vừa gỡ đơn khỏi bàn (đơn KHÔNG
  // bị huỷ, vẫn xem/thanh toán được qua "Xem chi tiết đơn" hoặc trang thu ngân) để thẻ bàn
  // chuyển hẳn về giao diện bàn trống như các bàn chưa ai đặt.
  const releaseTable = async (table) => {
    if (!window.confirm(`Đặt lại ${table.name} về trạng thái trống? Hóa đơn hiện có sẽ được giữ nguyên để tiếp tục theo dõi/thanh toán.`)) return;
    return runAction(`reset:${table.id}`, async () => {
      try {
        await api.patch(`/tables/${table.id}/release`);
        push(`${table.name} đã sẵn sàng nhận khách mới`, 'success');
        await load();
      } catch (err) {
        push(err.message || 'Không thể cập nhật bàn', 'error');
      }
    });
  };

  const checkInReservation = async (reservation) => runAction(`check-in:${reservation.code}`, async () => {
    try {
      await api.post(`/reservations/${reservation.code}/check-in`);
      push(`Đã check-in khách ${reservation.name}`, 'success');
      await load();
    } catch (err) {
      push(err.message || 'Không thể check-in', 'error');
    }
  });

  const noShowReservation = async (reservation) => {
    if (!window.confirm(`Xác nhận hủy đặt bàn ${reservation.tableName} vì khách ${reservation.name} không đến?`)) return;
    return runAction(`no-show:${reservation.code}`, async () => {
      try {
        await api.post(`/reservations/${reservation.code}/no-show`);
        push('Đã hủy đặt bàn do khách không đến', 'success');
        await load();
      } catch (err) {
        push(err.message || 'Không thể cập nhật', 'error');
      }
    });
  };

  const completeReservation = async (reservation, order) => {
    if (!window.confirm(`Đặt lại ${reservation.tableName} về trạng thái trống?${order ? ` Hóa đơn #${order.code} vẫn được giữ để tiếp tục theo dõi/thanh toán.` : ''}`)) return;
    return runAction(`complete:${reservation.code}`, async () => {
      try {
        await api.post(`/reservations/${reservation.code}/complete`);
        await api.patch(`/tables/${reservation.tableId}/status`, null, { value: 'AVAILABLE' });
        push('Đã kết thúc lượt dùng bàn và mở bàn cho khách mới', 'success');
        await load();
      } catch (err) {
        push(err.message || 'Không thể hoàn tất', 'error');
      }
    });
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
            const resettingTable = busyAction === `reset:${t.id}`;
            const servingOrder = order && busyAction === `serve:${order.id}`;
            const checkingIn = reservation && busyAction === `check-in:${reservation.code}`;
            const markingNoShow = reservation && busyAction === `no-show:${reservation.code}`;
            const completingReservation = reservation && busyAction === `complete:${reservation.code}`;
            const isAnyActionBusy = Boolean(busyAction);
            const reminderDue = reservation?.status === 'USING' && reservation.reminderSent;
            const arrivalAttentionDue = reservation?.status === 'CONFIRMED' && reservation.arrivalAttentionSent;
            // FIX: bàn có khách đặt trước (reservation CONFIRMED, chưa check-in) nhưng
            // table.status vẫn là AVAILABLE (đúng thiết kế — bàn vẫn dùng được cho khách
            // vãng lai tới trước giờ hẹn, xem ghi chú TableReservationController) khiến
            // nhãn hiện "Trống" ngay phía trên khối "Đặt bàn 18:00..." — nhìn mâu thuẫn.
            // Chỉ đổi NHÃN hiển thị ở đây (không đụng t.status thật) khi đang có đặt bàn
            // chờ khách tới, dùng lại đúng kiểu "RESERVED" đã có sẵn style trong hệ thống.
            const awaitingArrival = reservation?.status === 'CONFIRMED' && t.status === 'AVAILABLE';
            const displayStatus = awaitingArrival ? 'RESERVED' : t.status;
            const displayLabel = awaitingArrival ? TABLE_STATUS_LABEL.RESERVED : TABLE_STATUS_LABEL[t.status];
            return (
              <div className={`dine-table${reminderDue ? ' table-reminder-due' : ''}`} key={t.id}>
                <span className={`table-status ${displayStatus}`}>{displayLabel}</span>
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
                      <button className="btn dark" disabled={isAnyActionBusy} onClick={() => checkInReservation(reservation)}>
                        {checkingIn && <LoaderCircle className="spin" size={14} />} {checkingIn ? 'Đang check-in…' : 'Khách đã đến'}
                      </button>
                      {arrivalAttentionDue && (
                        <button className="btn" disabled={isAnyActionBusy} onClick={() => noShowReservation(reservation)}>
                          {markingNoShow && <LoaderCircle className="spin" size={14} />} {markingNoShow ? 'Đang cập nhật…' : 'Hủy do không đến'}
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
                    {order && (
                      <>
                        <div className="row" style={{ padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                          <div className="grow">
                            <b>#{order.code}</b>
                            <small>{formatVnd(order.total)}</small>
                          </div>
                          <StatusPill status={order.status} />
                        </div>
                        {order.status === 'READY' && (
                          <button className="btn dark" style={{ width: '100%', marginBottom: 8 }} disabled={isAnyActionBusy} onClick={() => serve(order.id)}>
                            {servingOrder && <LoaderCircle className="spin" size={14} />} {servingOrder ? 'Đang cập nhật…' : 'Đã phục vụ'}
                          </button>
                        )}
                        <button className="link-btn" style={{ display: 'block', marginBottom: 8, fontSize: 12 }} onClick={() => navigate(`/don-hang/${order.code}`)}>
                          Xem chi tiết đơn
                        </button>
                      </>
                    )}
                    <button className="btn dark" style={{ width: '100%' }} disabled={isAnyActionBusy} onClick={() => completeReservation(reservation, order)}>
                      {completingReservation && <LoaderCircle className="spin" size={14} />} {completingReservation ? 'Đang đặt lại…' : 'Đặt lại bàn'}
                    </button>
                  </div>
                )}

                {order && reservation?.status !== 'USING' ? (
                  <>
                    <div className="row" style={{ padding: '8px 0' }}>
                      <div className="grow">
                        <b>#{order.code}</b>
                        <small>{formatVnd(order.total)}</small>
                      </div>
                      <StatusPill status={order.status} />
                    </div>
                    <button className="link-btn" style={{ display: 'block', marginTop: 8, fontSize: 12 }} onClick={() => navigate(`/don-hang/${order.code}`)}>
                      Xem chi tiết đơn
                    </button>
                    <button className="btn" style={{ width: '100%', marginTop: 8 }} disabled={isAnyActionBusy} onClick={() => releaseTable(t)}>
                      {resettingTable && <LoaderCircle className="spin" size={14} />} {resettingTable ? 'Đang đặt lại…' : 'Đặt lại bàn'}
                    </button>
                  </>
                // FIX: đang có đặt bàn chờ khách tới (khối "Khách đã đến" ở trên đã hiện
                // hành động cần làm) thì không hiện thêm "Tạo đơn hộ khách" nữa — 2 nút
                // cùng lúc cho cùng 1 bàn dễ gây nhầm lẫn nhân viên nên làm cái nào trước.
                ) : t.status === 'AVAILABLE' && !awaitingArrival ? (
                  <button className="btn dark" style={{ width: '100%' }} onClick={() => navigate(`/menu?table=${t.code}`)}>
                    <Plus size={14} /> Tạo đơn hộ khách
                  </button>
                ) : !reservation ? (
                  <button className="btn" style={{ width: '100%' }} disabled={isAnyActionBusy} onClick={() => freeTable(t)}>
                    {resettingTable && <LoaderCircle className="spin" size={14} />} {resettingTable ? 'Đang đặt lại…' : 'Đặt lại bàn'}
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
