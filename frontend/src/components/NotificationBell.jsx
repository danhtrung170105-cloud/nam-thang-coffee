import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, Clock, Timer } from 'lucide-react';
import { api } from '../lib/api';
import { useRealtime } from '../lib/ws';

const STALE_MINUTES = 20;

/**
 * Chuông thông báo dùng chung cho mọi vai trò (đặt trong StaffShell) — gom 2 việc cần chú ý mà
 * trước đây phải tự để ý mới thấy: nguyên liệu sắp hết, và đơn đã phục vụ nhưng chờ thanh toán
 * khá lâu (>20 phút) mà chưa ai xử lý.
 */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [lowStock, setLowStock] = useState([]);
  const [stale, setStale] = useState([]);
  const [dueReservations, setDueReservations] = useState([]);
  const bellRef = useRef(null);

  const load = () => {
    api.get('/inventory/low-stock').then(setLowStock).catch(() => setLowStock([]));
    api
      .get('/orders')
      .then((orders) => {
        const now = Date.now();
        setStale(
          (orders || []).filter(
            (o) => o.status === 'SERVED' && now - new Date(o.createdAt).getTime() > STALE_MINUTES * 60 * 1000
          )
        );
      })
      .catch(() => setStale([]));
    // MỚI (đặt bàn theo khung giờ): bàn đang USING mà server đã đánh dấu reminderSent nghĩa
    // là sắp hết giờ trong 30 phút tới (xem ReservationReminderService) — nhắc nhân viên chủ
    // động hỏi khách có gia hạn hay dọn bàn cho lượt kế tiếp.
    api
      .get('/reservations', { date: new Date().toISOString().slice(0, 10) })
      .then((list) => setDueReservations((list || []).filter((r) => r.status === 'USING' && r.reminderSent)))
      .catch(() => setDueReservations([]));
  };

  useEffect(load, []);
  useRealtime('/topic/orders', load);
  useRealtime('/topic/tables', load);
  // MỚI: cảnh báo sắp hết nguyên liệu cập nhật ngay khi có ai nhập/sửa kho, thay vì chờ tối
  // đa 60s ở vòng lặp polling bên dưới.
  useRealtime('/topic/inventory', load);

  useEffect(() => {
    const interval = window.setInterval(load, 60000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const closeOnOutsidePress = (event) => {
      if (bellRef.current && !bellRef.current.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const count = lowStock.length + stale.length + dueReservations.length;

  return (
    <div className="notif-bell-wrap" ref={bellRef}>
      <button className="notif-bell" type="button" onClick={() => setOpen((o) => !o)} aria-label="Thông báo" aria-expanded={open}>
        <Bell size={18} />
        {count > 0 && <span className="notif-badge">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-head"><div><span>Cần lưu ý</span><h4>Thông báo</h4></div>{count > 0 && <b>{count}</b>}</div>
          {count === 0 && <p className="empty">Không có gì cần chú ý.</p>}
          {stale.map((o) => (
            <Link to={`/don-hang/${o.code}`} key={`o-${o.id}`} className="notif-item" onClick={() => setOpen(false)}>
              <Clock size={14} />
              <span>
                Đơn #{o.code} đã phục vụ nhưng chờ thanh toán hơn {STALE_MINUTES} phút
              </span>
            </Link>
          ))}
          {lowStock.map((i) => (
            <Link to="/kho" key={`i-${i.id}`} className="notif-item" onClick={() => setOpen(false)}>
              <AlertTriangle size={14} />
              <span>
                {i.name} sắp hết ({i.stock} {i.unit}) — xem kho nguyên liệu
              </span>
            </Link>
          ))}
          {dueReservations.map((r) => (
            <Link to="/thu-ngan/ban" key={`r-${r.code}`} className="notif-item" onClick={() => setOpen(false)}>
              <Timer size={14} />
              <span>
                {r.tableName} sắp hết giờ sử dụng (đến {(r.endTime || '').slice(11, 16)}) · khách {r.name}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
