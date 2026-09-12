import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, Clock } from 'lucide-react';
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

  const count = lowStock.length + stale.length;

  return (
    <div className="notif-bell-wrap" onMouseLeave={() => setOpen(false)}>
      <button className="notif-bell" onClick={() => setOpen((o) => !o)} aria-label="Thông báo">
        <Bell size={18} />
        {count > 0 && <span className="notif-badge">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div className="notif-dropdown">
          <h4>Thông báo</h4>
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
            <div key={`i-${i.id}`} className="notif-item">
              <AlertTriangle size={14} />
              <span>
                {i.name} sắp hết ({i.stock} {i.unit})
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
