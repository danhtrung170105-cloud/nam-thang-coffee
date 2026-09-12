import { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Clock, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import RevenueChart from '../../components/RevenueChart';
import { api } from '../../lib/api';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const RANGES = [
  { days: 7, label: '7 ngày' },
  { days: 14, label: '14 ngày' },
  { days: 30, label: '30 ngày' },
];

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [insight, setInsight] = useState('');
  const [dashboardError, setDashboardError] = useState(false);

  useEffect(() => {
    setDashboardError(false);
    api.get('/dashboard', { days })
      .then(setData)
      .catch(() => {
        setData(null);
        setDashboardError(true);
      });
  }, [days]);

  useEffect(() => {
    api.get('/ai/insight').then((r) => setInsight(r.insight)).catch(() => {});
  }, []);

  if (!data && !dashboardError) return <StaffShell navItems={MANAGER_NAV}><Loading /></StaffShell>;

  if (dashboardError) {
    return (
      <StaffShell navItems={MANAGER_NAV}>
        <div className="panel" style={{ maxWidth: 680, margin: '64px auto', textAlign: 'center', padding: 32 }}>
          <AlertTriangle size={28} style={{ color: 'var(--warn)' }} />
          <h2 style={{ marginTop: 12 }}>Chưa thể tải số liệu quản trị</h2>
          <p className="empty" style={{ marginTop: 8 }}>
            Dịch vụ đơn hàng của hệ thống chưa sẵn sàng. Vui lòng thử lại sau hoặc liên hệ quản trị viên.
          </p>
        </div>
      </StaffShell>
    );
  }

  const slowProducts = data.slowProducts || [];
  const peakHours = data.peakHours || [];
  const peakMax = Math.max(1, ...peakHours.map((p) => Number(p.count ?? p.orders ?? 0)));

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Tổng quan quán</h1>
          <p>Số liệu cập nhật theo thời gian thực từ đơn hàng thật.</p>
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

      <div className="work-stats">
        <div className="stat">
          <span>DOANH THU HÔM NAY</span>
          <h2>{formatVnd(data.summary.revenueToday)}</h2>
        </div>
        <div className="stat">
          <span>TỔNG ĐƠN</span>
          <h2>{data.summary.ordersTotal}</h2>
          <em>{data.summary.ordersToday} đơn hôm nay</em>
        </div>
        <div className="stat">
          <span>ĐƠN ĐANG XỬ LÝ</span>
          <h2>{data.summary.activeOrders}</h2>
        </div>
        <div className="stat">
          <span>NGUYÊN LIỆU SẮP HẾT</span>
          <h2 style={{ color: data.summary.lowStockItems > 0 ? 'var(--warn)' : undefined }}>{data.summary.lowStockItems}</h2>
        </div>
      </div>

      {insight && (
        <div className="ai" style={{ marginTop: 6 }}>
          <div className="ai-icon">
            <Sparkles size={18} />
          </div>
          <h3>Nhận xét từ AI</h3>
          <p style={{ marginTop: 8 }}>{insight}</p>
        </div>
      )}

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="toolbar">
          <h2>
            <BarChart3 size={18} /> Doanh thu theo ngày
          </h2>
          <div className="range-picker">
            {RANGES.map((r) => (
              <button key={r.days} className={days === r.days ? 'selected' : ''} onClick={() => setDays(r.days)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <RevenueChart data={data.revenueByDay} />
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <h2>
            <TrendingUp size={18} /> Món bán chạy
          </h2>
          {data.topProducts.length === 0 && <p className="empty">Chưa có dữ liệu.</p>}
          {data.topProducts.map((p, idx) => (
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
          {slowProducts.length === 0 && <p className="empty">Chưa có dữ liệu.</p>}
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

      {peakHours.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h2>
            <Clock size={18} /> Giờ cao điểm
          </h2>
          <div className="peak-hours">
            {peakHours.map((p) => {
              const count = Number(p.count ?? p.orders ?? 0);
              const h = Math.max(2, (count / peakMax) * 60);
              return (
                <div className="peak-hour-col" key={p.hour} title={`${p.hour}h — ${count} đơn`}>
                  <div className="peak-hour-bar" style={{ height: h }} />
                  {p.hour % 3 === 0 && <span>{p.hour}h</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </StaffShell>
  );
}
