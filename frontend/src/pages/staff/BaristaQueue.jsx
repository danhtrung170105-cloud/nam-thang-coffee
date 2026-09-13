import { useEffect, useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, ORDER_TYPE_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';


const COLUMNS = [
  { status: 'CONFIRMED', title: 'Chờ pha chế', action: 'PREPARING', actionLabel: 'Bắt đầu pha chế' },
  { status: 'PREPARING', title: 'Đang pha chế', action: 'READY', actionLabel: 'Hoàn thành' },
  { status: 'READY', title: 'Sẵn sàng phục vụ', action: null, actionLabel: null },
];

const PAYMENT_METHOD_LABEL = { CASH: 'Tiền mặt', QR: 'QR / chuyển khoản', CARD: 'Thẻ', VNPAY: 'VNPay', MOMO: 'MoMo', ZALOPAY: 'ZaloPay' };
const ORDER_TYPE_DETAIL = { DINE_IN: 'Dùng tại quán', TAKEAWAY: 'Mang về', DELIVERY: 'Giao hàng' };

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')}đ`;

function printTicket(order) {
  const ticket = window.open('', '_blank', 'width=420,height=720');
  if (!ticket) return false;
  const orderType = ORDER_TYPE_DETAIL[order.orderType] || order.orderType || 'Chưa xác định';
  const payment = PAYMENT_METHOD_LABEL[order.paymentMethod] || order.paymentMethod || 'Chưa chọn';
  const lines = (order.items || []).map((item) => `<tr><td><b>${item.quantity} × ${escapeHtml(item.productName)}</b>${item.size ? `<br><small>Size: ${escapeHtml(item.size)}</small>` : ''}${item.toppings ? `<br><small>+ ${escapeHtml(item.toppings)}</small>` : ''}</td><td>${money(item.lineTotal)}</td></tr>`).join('');
  const customer = [order.customerName, order.customerPhone].filter(Boolean).map(escapeHtml).join(' · ') || 'Khách tại quán';
  ticket.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu đơn ${escapeHtml(order.code)}</title><style>body{width:76mm;margin:0 auto;padding:8mm 5mm;color:#1f1a17;font:12px Arial,sans-serif}h1,h2,p{margin:0}h1{text-align:center;font:700 22px Georgia,serif}h2{margin:4px 0 14px;text-align:center;font-size:11px;letter-spacing:1px}.meta{border-top:1px dashed #777;border-bottom:1px dashed #777;padding:8px 0;line-height:1.6}.meta b{display:inline-block;min-width:96px}table{width:100%;border-collapse:collapse;margin-top:8px}td{padding:7px 0;border-bottom:1px dashed #aaa;vertical-align:top}td:last-child{text-align:right;white-space:nowrap}small{color:#555}.total{margin-top:9px;font-size:13px;font-weight:700;text-align:right}.note{margin-top:9px;padding:7px;background:#f4f1ed;font-style:italic}.foot{margin-top:16px;border-top:1px dashed #777;padding-top:8px;text-align:center;font-size:10px}@media print{body{padding:0}}</style></head><body><h1>Năm Tháng Coffee</h1><h2>PHIẾU PHA CHẾ / PHIẾU KHAY</h2><div class="meta"><div><b>Mã đơn:</b> #${escapeHtml(order.code)}</div><div><b>Thời gian:</b> ${escapeHtml(formatDateTime(order.createdAt))}</div><div><b>Hình thức:</b> ${escapeHtml(orderType)}</div><div><b>Bàn:</b> ${escapeHtml(order.table?.name || 'Không áp dụng')}</div><div><b>Khách:</b> ${customer}</div><div><b>Thanh toán:</b> ${escapeHtml(payment)} · ${order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chờ thanh toán'}</div>${order.deliveryAddress ? `<div><b>Địa chỉ:</b> ${escapeHtml(order.deliveryAddress)}</div>` : ''}</div><table>${lines}</table><div class="total">TỔNG CỘNG: ${money(order.total)}</div>${order.note ? `<div class="note">Ghi chú: ${escapeHtml(order.note)}</div>` : ''}<div class="foot">Vui lòng kiểm tra món trước khi giao khách<br>Cảm ơn bạn đã đồng hành cùng Năm Tháng.</div><script>window.onload=()=>window.print()<\/script></body></html>`);
  ticket.document.close();
  return true;
}

export default function BaristaQueue() {
  const { user } = useAuth();
  const navItems = staffNavForRole(user?.role);
  const [orders, setOrders] = useState(null);
  const [query, setQuery] = useState('');
  const { push } = useToast();

  const load = () => {
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
  };

  useEffect(load, []);
  useRealtime('/topic/kitchen', load);

  const grouped = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = (o) =>
      !term ||
      o.code.toLowerCase().includes(term) ||
      (o.items || []).some((i) => i.productName.toLowerCase().includes(term));
    const g = { CONFIRMED: [], PREPARING: [], READY: [] };
    (orders || []).forEach((o) => {
      if (g[o.status] && matches(o)) g[o.status].push(o);
    });
    return g;
  }, [orders, query]);

  const advance = async (orderId, status) => {
    try {
      await api.patch(`/orders/${orderId}/status`, null, { value: status });
      push(status === 'PREPARING' ? 'Bắt đầu pha chế' : 'Món đã sẵn sàng', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    }
  };

  if (orders === null) return <StaffShell navItems={navItems}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Hàng chờ pha chế</h1>
          <p>Realtime — đơn mới từ khách sẽ tự động hiện ở đây.</p>
        </div>
      </div>

      <div className="list-search" style={{ marginTop: 18 }}>
        <Search size={15} />
        <input placeholder="Tìm theo mã đơn hoặc tên món..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 24, alignItems: 'start' }}>
        {COLUMNS.map((col) => (
          <div key={col.status}>
            <div className="work-heading">
              {col.title} <span>{grouped[col.status].length}</span>
            </div>
            <div style={{ display: 'grid', gap: 14 }}>
              {grouped[col.status].length === 0 && <p className="empty">Không có đơn</p>}
              {grouped[col.status].map((o) => (
                <div className="order-card" key={o.id}>
                  <div className="order-top">
                    <h3 style={{ margin: 0 }}>
                      #{o.code} <small>{o.table?.name || ORDER_TYPE_LABEL[o.orderType] || ''}</small>
                    </h3>
                  </div>
                  <p className="muted" style={{ fontSize: 11, margin: '4px 0 8px' }}>
                    {formatDateTime(o.createdAt)} · {ORDER_TYPE_DETAIL[o.orderType] || ORDER_TYPE_LABEL[o.orderType] || 'Chưa xác định'}
                  </p>
                  <div className="barista-order-info">
                    <span>Bàn: <b>{o.table?.name || 'Không áp dụng'}</b></span>
                    <span>{PAYMENT_METHOD_LABEL[o.paymentMethod] || o.paymentMethod || 'Chưa chọn thanh toán'} · {o.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chờ thanh toán'}</span>
                    {(o.customerName || o.customerPhone) && <span>Khách: {[o.customerName, o.customerPhone].filter(Boolean).join(' · ')}</span>}
                  </div>
                  {o.items.map((i) => (
                    <div className="order-line" key={i.id}>
                      <span>
                        {i.quantity} × {i.productName} {i.size ? `(${i.size})` : ''} {i.toppings ? `+ ${i.toppings}` : ''}
                      </span>
                      <span className="meta">{money(i.lineTotal)}</span>
                    </div>
                  ))}
                  <div className="barista-order-total"><span>Tổng đơn</span><b>{money(o.total)}</b></div>
                  {o.note && <p className="warning" style={{ fontSize: 12, marginTop: 8 }}>Ghi chú: {o.note}</p>}
                  <footer>
                    <button className="ghost" onClick={() => { if (!printTicket(o)) push('Trình duyệt đang chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.', 'error'); }}><Printer size={14} /> In phiếu</button>
                    {col.action && (
                      <button onClick={() => advance(o.id, col.action)}>{col.actionLabel}</button>
                    )}
                  </footer>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </StaffShell>
  );
}
