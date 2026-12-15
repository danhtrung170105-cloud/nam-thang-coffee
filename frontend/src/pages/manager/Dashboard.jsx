import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Armchair, BarChart3, ClipboardList, Clock,
  CreditCard, TrendingDown, TrendingUp,
} from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import RevenueChart from '../../components/RevenueChart';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const RANGES = [
  { days: 7, label: '7 ngày' },
  { days: 14, label: '14 ngày' },
  { days: 30, label: '30 ngày' },
];

const ACTIVE_ORDER_STATUSES = new Set(['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);
// Giống RESERVATION_ACTIONABLE ở trang Phục vụ & bàn (WaiterTables.jsx): các trạng thái đặt
// bàn còn cần theo dõi (khách đã đặt chờ tới, hoặc đang ngồi dùng bàn).
const RESERVATION_ACTIONABLE = new Set(['CONFIRMED', 'CHECKED_IN', 'USING']);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const [endDate, setEndDate] = useState(today());
  const [data, setData] = useState(null);
  const [insight, setInsight] = useState('');
  const [hoveredPeak, setHoveredPeak] = useState(null);
  const [dashboardError, setDashboardError] = useState(false);
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const [live, setLive] = useState({ tables: [], orders: [], reservations: [] });
  const [liveReady, setLiveReady] = useState(false);
  const [liveError, setLiveError] = useState(false);
  const navigate = useNavigate();

  const loadLive = useCallback(async () => {
    try {
      const [tables, orders, reservations] = await Promise.all([
        api.get('/tables'), api.get('/orders'), api.get('/reservations', { date: today() }),
      ]);
      setLive({ tables, orders, reservations });
      setLiveReady(true);
      setLiveError(false);
    } catch {
      setLiveError(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retryTimer;
    setDashboardError(false);
    const loadDashboard = async (attempt = 0) => {
      try {
        // Render có thể đánh thức order-service trong lần đầu quản lý mở dashboard.
        // Làm nóng trước rồi thử lại vài lần để không hiện lỗi giả khi service vẫn đang lên.
        await api.warmOrderService();
        const response = await api.get('/dashboard', { days, endDate });
        if (!active) return;
        setData(response);
        setDashboardError(false);
      } catch {
        if (!active) return;
        if (attempt < 2) {
          retryTimer = window.setTimeout(() => loadDashboard(attempt + 1), 3000);
          return;
        }
        setData(null);
        setDashboardError(true);
      }
    };
    loadDashboard();
    return () => { active = false; window.clearTimeout(retryTimer); };
  }, [days, endDate, dashboardRetry]);

  useEffect(() => {
    api.get('/ai/insight').then((r) => setInsight(r.insight)).catch(() => {});
  }, []);

  useEffect(() => {
    loadLive();
    const interval = window.setInterval(loadLive, 30000);
    return () => window.clearInterval(interval);
  }, [loadLive]);

  // Số liệu vận hành của quản trị phải đổi cùng thời điểm với pha chế/thu ngân;
  // polling 30 giây chỉ còn là lớp dự phòng khi kết nối realtime bị gián đoạn.
  useRealtime('/topic/orders', () => {
    loadLive();
    setDashboardRetry((value) => value + 1);
  });
  useRealtime('/topic/tables', loadLive);

  if (!data && !dashboardError) return <StaffShell navItems={MANAGER_NAV}><Loading /></StaffShell>;

  if (dashboardError) {
    return (
      <StaffShell navItems={MANAGER_NAV}>
        <div className="panel" style={{ maxWidth: 680, margin: '64px auto', textAlign: 'center', padding: 32 }}>
          <AlertTriangle size={28} style={{ color: 'var(--warn)' }} />
          <h2 style={{ marginTop: 12 }}>Chưa thể tải số liệu quản trị</h2>
          <p className="empty" style={{ marginTop: 8 }}>
            Chưa kết nối được dữ liệu đơn hàng. Dịch vụ có thể vừa khởi động, vui lòng tải lại để thử lần nữa.
          </p>
          <button className="btn dark" style={{ marginTop: 16 }} onClick={() => setDashboardRetry((value) => value + 1)}>Tải lại số liệu</button>
        </div>
      </StaffShell>
    );
  }

  const topProducts = data.topProducts || [];
  const slowProducts = data.slowProducts || [];
  const peakHours = data.peakHours || [];
  const peakMax = Math.max(1, ...peakHours.map((p) => Number(p.orderCount ?? p.count ?? p.orders ?? 0)));
  const activeOrders = live.orders.filter((order) => ACTIVE_ORDER_STATUSES.has(order.status));
  // FIX (thẻ "Bàn đang có khách / giữ chỗ" báo thiếu so với thực tế): table.status có thể
  // vẫn là AVAILABLE dù bàn đang có đơn hoạt động (vd nhân viên bấm nhầm "Đặt lại bàn" trong
  // lúc đơn vẫn mở) hoặc đang có khách đặt trước chờ tới (đúng thiết kế ở TableReservationController
  // — bàn vẫn để vãng lai dùng được nên KHÔNG đổi table.status, xem WaiterTables.jsx). Đếm thêm
  // 2 tín hiệu này thay vì chỉ tin tuyệt đối table.status để khớp với những gì trang Phục vụ & bàn
  // đang hiển thị cho từng thẻ bàn.
  const activeOrderTableCodes = new Set(activeOrders.filter((order) => order.table).map((order) => order.table.code));
  const heldTableIds = new Set(
    live.reservations.filter((reservation) => RESERVATION_ACTIONABLE.has(reservation.status)).map((reservation) => reservation.tableId)
  );
  const occupiedTables = live.tables.filter((table) =>
    ['OCCUPIED', 'PAYMENT_PENDING', 'RESERVED'].includes(table.status)
    || activeOrderTableCodes.has(table.code)
    || heldTableIds.has(table.id)
  );
  const waitingPrep = activeOrders.filter((order) => ['CREATED', 'CONFIRMED'].includes(order.status)).length;
  const preparing = activeOrders.filter((order) => order.status === 'PREPARING').length;
  const readyToServe = activeOrders.filter((order) => order.status === 'READY').length;
  const awaitingPayment = activeOrders.filter((order) => order.status === 'SERVED').length;
  const upcomingReservations = live.reservations.filter((reservation) => reservation.status === 'CONFIRMED').length;
  const urgentItems = [
    data.summary.lowStockItems > 0 && {
      icon: AlertTriangle,
      label: 'Nguyên liệu sắp hết',
      detail: `${data.summary.lowStockItems} mục cần kiểm tra`,
      to: '/quan-ly/kho',
      tone: 'warning',
    },
    readyToServe > 0 && {
      icon: ClipboardList,
      label: 'Đơn chờ phục vụ',
      detail: `${readyToServe} đơn đã pha xong`,
      to: '/thu-ngan/ban',
      tone: 'ready',
    },
    awaitingPayment > 0 && {
      icon: CreditCard,
      label: 'Đơn chờ thanh toán',
      detail: `${awaitingPayment} đơn cần thu ngân xử lý`,
      to: '/thu-ngan',
      tone: 'payment',
    },
  ].filter(Boolean);

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Tổng quan</h1>
        </div>
      </div>

      {data.summary.lowStockItems > 0 && (
        <div className="alert-banner">
          <AlertTriangle size={16} />
          <span>
            Có <b>{data.summary.lowStockItems}</b> nguyên liệu sắp hết — kiểm tra ở mục Kho nguyên liệu.
          </span>
        </div>
      )}

      <section className="dashboard-metrics">
        <article className="dashboard-metric-card is-revenue">
          <span>Doanh thu hôm nay</span>
          <h2>{formatVnd(data.summary.revenueToday)}</h2>
        </article>
        <article className="dashboard-metric-card">
          <span>Tổng đơn</span>
          <h2>{data.summary.totalOrders}</h2>
          <em>{data.summary.ordersToday} đơn hôm nay</em>
        </article>
        <article className="dashboard-metric-card">
          <span>Đơn đang xử lý</span>
          <h2>{data.summary.activeOrders}</h2>
        </article>
        <article className="dashboard-metric-card is-warning">
          <span>Nguyên liệu sắp hết</span>
          <h2>{data.summary.lowStockItems}</h2>
        </article>
        <article className="dashboard-metric-card">
          <span>Doanh thu tuần này</span>
          <h2>{formatVnd(data.summary.revenueThisWeek)}</h2>
          <em>Tính từ thứ Hai</em>
        </article>
        <article className="dashboard-metric-card">
          <span>Doanh thu tháng này</span>
          <h2>{formatVnd(data.summary.revenueThisMonth)}</h2>
          <em>Tính từ ngày 1</em>
        </article>
      </section>

      <section className="dashboard-operations" aria-label="Tình hình vận hành ca hiện tại">
        <div className="dashboard-section-heading">
          <div>
            <h2>Tình hình quán ngay lúc này</h2>
          </div>
        </div>
        {liveError ? <p role="status">Chưa cập nhật được tình hình vận hành. <button className="btn" onClick={loadLive}>Thử lại</button></p> : !liveReady ? <Loading label="Đang cập nhật tình hình vận hành…" /> : <div className="dashboard-live-grid">
          <div className="dashboard-live-card">
            <Armchair size={20} />
            <div><span>Bàn đang có khách / giữ chỗ</span><b>{occupiedTables.length}<small> / {live.tables.length || 0} bàn</small></b></div>
          </div>
          <div className="dashboard-live-card">
            <ClipboardList size={20} />
            <div><span>Đơn chờ pha chế</span><b>{waitingPrep}<small> đơn</small></b></div>
          </div>
          <div className="dashboard-live-card">
            <Clock size={20} />
            <div><span>Đang pha chế</span><b>{preparing}<small> đơn</small></b></div>
          </div>
          <div className="dashboard-live-card">
            <Armchair size={20} />
            <div><span>Lịch hẹn cần đón hôm nay</span><b>{upcomingReservations}<small> lượt</small></b></div>
          </div>
        </div>}
      </section>

      <div className="dashboard-action-grid">
        <section className="panel dashboard-action-panel">
          <div className="dashboard-section-heading compact">
            <div><h2>Việc cần xử lý</h2></div>
          </div>
          {!liveReady || liveError ? <p className="empty">Đang chờ số liệu vận hành để xác định việc cần xử lý.</p> : urgentItems.length ? urgentItems.map((item) => {
            const Icon = item.icon;
            return <button className={`dashboard-urgent ${item.tone}`} key={item.label} onClick={() => navigate(item.to)}>
              <Icon size={18} /><span><b>{item.label}</b><small>{item.detail}</small></span><ArrowRight size={17} />
            </button>;
          }) : <p className="dashboard-all-clear">Mọi việc đang ổn định. Chưa có mục nào cần ưu tiên.</p>}
        </section>
      </div>

      {insight && (
        <section className="dashboard-insight">
          <div><h2>Gợi ý vận hành</h2><p>{insight}</p></div>
        </section>
      )}

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="toolbar">
          <h2>
            <BarChart3 size={18} /> Doanh thu theo ngày
          </h2>
          <div className="dashboard-chart-controls">
            <label className="dashboard-date-picker">
              <span>Xem đến ngày</span>
              <input type="date" value={endDate} max={today()} onChange={(event) => setEndDate(event.target.value || today())} />
            </label>
            <div className="range-picker">
              {RANGES.map((r) => (
                <button key={r.days} className={days === r.days ? 'selected' : ''} onClick={() => setDays(r.days)}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <RevenueChart data={data.revenueByDay} />
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <h2>
            <TrendingUp size={18} /> Món bán chạy
          </h2>
          {topProducts.length === 0 && <p className="empty">Chưa có dữ liệu trong khoảng thời gian này.</p>}
          {topProducts.map((p, idx) => (
            <div className="row" key={p.productId}>
              <div className="grow">
                <b>
                  {idx + 1}. {p.productName}
                </b>
                <small>{p.quantitySold} đã bán</small>
              </div>
              <span>{formatVnd(p.revenue)}</span>
            </div>
          ))}
        </div>

        <div className="panel">
          <h2>
            <TrendingDown size={18} /> Món bán chậm
          </h2>
          {slowProducts.length === 0 && <p className="empty">{topProducts.length ? 'Doanh số các món đang tương đương — chưa có món bán chậm.' : 'Chưa có dữ liệu trong khoảng thời gian này.'}</p>}
          {slowProducts.map((p) => (
            <div className="row" key={p.productId}>
              <div className="grow">
                <b>{p.productName}</b>
                <small>{p.quantitySold} đã bán</small>
              </div>
              <span>{formatVnd(p.revenue)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <h2>
          <Clock size={18} /> Giờ cao điểm
        </h2>
        {peakHours.length > 0 ? (
          <div className="peak-hours">
            {peakHours.map((p) => {
              const count = Number(p.orderCount ?? p.count ?? p.orders ?? 0);
              const h = Math.max(2, (count / peakMax) * 60);
              return (
                <button className={`peak-hour-col${hoveredPeak === p.hour ? ' is-hovered' : ''}`} key={p.hour} type="button" onMouseEnter={() => setHoveredPeak(p.hour)} onMouseLeave={() => setHoveredPeak(null)} onFocus={() => setHoveredPeak(p.hour)} onBlur={() => setHoveredPeak(null)} aria-label={`${p.hour}:00, ${count} đơn`}>
                  <span className="peak-hour-tip">{String(p.hour).padStart(2, '0')}:00 · {count} đơn</span>
                  <span className="peak-hour-bar" style={{ height: h }} />
                  <span className="peak-hour-label">{p.hour % 3 === 0 ? `${p.hour}h` : ''}</span>
                </button>
              );
            })}
          </div>
        ) : <p className="empty">Chưa có đơn đã thanh toán trong khoảng thời gian này.</p>}
      </div>
    </StaffShell>
  );
}
