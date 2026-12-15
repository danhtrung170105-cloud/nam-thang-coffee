import { useMemo, useState } from 'react';
import { formatVnd } from '../lib/format';

/**
 * Biểu đồ doanh thu theo ngày — tự vẽ bằng SVG (không cần thêm thư viện ngoài, tránh phải
 * `npm install` thêm gói mới). Có gridline, cột theo tỉ lệ, và tooltip khi rê chuột vào từng cột.
 */
export default function RevenueChart({ data }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const width = 720;
  const height = 220;
  const padTop = 16;
  const padBottom = 30;
  const padLeft = 8;
  const padRight = 8;

  const points = data || [];
  const max = Math.max(1, ...points.map((d) => Number(d.revenue) || 0));
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const gap = points.length > 14 ? 3 : 10;
  const barWidth = points.length ? Math.max(4, plotWidth / points.length - gap) : 0;

  const bars = useMemo(
    () =>
      points.map((d, i) => {
        const revenue = Number(d.revenue) || 0;
        const barHeight = (revenue / max) * plotHeight;
        const x = padLeft + i * (barWidth + gap);
        const y = padTop + (plotHeight - barHeight);
        const orders = d.orders ?? d.orderCount ?? d.count ?? null;
        return { ...d, date: d.date ?? d.day, revenue, orders, x, y, barHeight };
      }),
    [points, max, plotHeight, barWidth, gap]
  );

  if (points.length === 0) {
    return <p className="empty">Chưa có dữ liệu doanh thu.</p>;
  }

  const active = activeIndex !== null ? bars[activeIndex] : null;
  const activeCenter = active ? ((active.x + barWidth / 2) / width) * 100 : 50;
  const tooltipAlignment = activeCenter < 12 ? ' is-start' : activeCenter > 88 ? ' is-end' : '';

  return (
    <div className="revenue-chart">
      <svg viewBox={`0 0 ${width} ${height}`} className="revenue-chart-svg" preserveAspectRatio="none">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padTop + plotHeight * (1 - t);
          return <line key={t} x1={padLeft} x2={width - padRight} y1={y} y2={y} className="revenue-chart-grid" />;
        })}
        {bars.map((bar, i) => (
          <g key={bar.date} onMouseEnter={() => setActiveIndex(i)} onMouseLeave={() => setActiveIndex(null)}>
            <rect x={bar.x} y={padTop} width={barWidth} height={plotHeight} fill="transparent" />
            <rect
              x={bar.x}
              y={bar.y}
              width={barWidth}
              height={Math.max(1, bar.barHeight)}
              rx={Math.min(4, barWidth / 2)}
              className={`revenue-chart-bar${activeIndex === i ? ' active' : ''}`}
            />
            {points.length <= 14 && (
              <text x={bar.x + barWidth / 2} y={height - 8} textAnchor="middle" className="revenue-chart-label">
                {bar.date}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div
        className={`revenue-chart-tooltip${tooltipAlignment}`}
        style={{ visibility: active ? 'visible' : 'hidden', left: `${activeCenter}%` }}
      >
        {active && (
          <>
            <b>{active.date}</b>
            <span>{formatVnd(active.revenue)}</span>
            {active.orders !== null && <small>{active.orders} đơn</small>}
          </>
        )}
      </div>
    </div>
  );
}
