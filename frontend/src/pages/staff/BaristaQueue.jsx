import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Coffee, LoaderCircle, Printer, Search, TimerReset, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import StatusPill from '../../components/StatusPill';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import ItemPreferences, { preferenceText } from '../../components/ItemPreferences';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatDateTime, isTodayVN, ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';


const COLUMNS = [
  { status: 'CREATED', title: 'Chờ xác nhận', icon: TimerReset, action: 'CONFIRMED', actionLabel: 'Xác nhận đơn', cancelAction: 'CANCELLED', cancelLabel: 'Hủy đơn' },
  { status: 'CONFIRMED', title: 'Chờ pha chế', icon: TimerReset, action: 'PREPARING', actionLabel: 'Bắt đầu pha chế', cancelAction: 'CANCELLED', cancelLabel: 'Hủy đơn' },
  // MỚI: thêm huỷ ở cột "Đang pha chế" — dành cho lúc bấm nhầm "Bắt đầu pha chế" nhưng
  // CHƯA thật sự pha món, để không treo đơn khiến khách tưởng đang được làm (xem
  // OrderService.TRANSITIONS — huỷ từ PREPARING vẫn hoàn kho đúng vì kho chỉ bị trừ lúc
  // đặt hàng, không phải lúc pha).
  { status: 'PREPARING', title: 'Đang pha chế', icon: Coffee, action: 'READY', actionLabel: 'Hoàn thành', cancelAction: 'CANCELLED', cancelLabel: 'Hủy' },
  { status: 'READY', title: 'Sẵn sàng phục vụ', icon: CheckCircle2, action: null, actionLabel: null },
];

const paymentDisplay = (order) => {
  if (order.paymentStatus === 'PAID') return `Đã thanh toán · ${PAYMENT_METHOD_LABEL[order.paymentMethod] || 'Thanh toán online'}`;
  if (order.paymentMethod === 'VNPAY') return `Chờ thanh toán ${PAYMENT_METHOD_LABEL[order.paymentMethod]}`;
  return 'Thanh toán tại quầy';
};

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')}đ`;

function printTicket(order) {
  const ticket = window.open('', '_blank', 'width=420,height=720');
  if (!ticket) return false;
  const orderType = ORDER_TYPE_LABEL[order.orderType] || order.orderType || 'Chưa xác định';
  const payment = paymentDisplay(order);
  const lines = (order.items || []).map((item) => `<tr><td><b>${item.quantity} × ${escapeHtml(item.productName)}</b>${item.size ? `<br><small>Size ${escapeHtml(item.size)}</small>` : ''}${item.toppings ? `<br><small>+ ${escapeHtml(item.toppings)}</small>` : ''}${preferenceText(item) ? `<br><small>${escapeHtml(preferenceText(item))}</small>` : ''}</td><td><small>${money(item.unitPrice)} / món</small><b>${money(item.lineTotal)}</b></td></tr>`).join('');
  const customer = [order.customerName, order.customerPhone].filter(Boolean).map(escapeHtml).join(' · ') || 'Khách tại bàn';
  const paymentState = order.paymentStatus === 'PAID' ? 'ĐÃ THANH TOÁN' : payment.startsWith('Chờ') ? 'CHỜ THANH TOÁN ONLINE' : 'THANH TOÁN TẠI QUẦY';
  ticket.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu đơn ${escapeHtml(order.code)}</title><style>@page{size:80mm auto;margin:0}*{box-sizing:border-box}body{width:80mm;margin:0 auto;padding:7mm 6mm 8mm;color:#29201b;font:12px/1.45 Arial,Helvetica,sans-serif}.brand{text-align:center}.brand-mark{display:inline-grid;width:28px;height:28px;place-items:center;border:1px solid #513b2f;border-radius:50%;font:700 16px Georgia,serif}.brand h1{margin:4px 0 0;color:#3f2c22;font:700 22px/1 Georgia,serif;letter-spacing:-.4px}.brand p{margin:5px 0 13px;color:#896b58;font-size:8px;font-weight:800;letter-spacing:1.65px}.rule{border:0;border-top:1px dashed #b9aaa0;margin:0}.ticket-head{display:flex;justify-content:space-between;align-items:flex-end;padding:11px 0 9px}.ticket-head b{font-size:14px}.ticket-head span{font-size:10px;color:#7b6658}.status{display:inline-block;margin-bottom:9px;padding:4px 7px;border-radius:3px;background:#f2e6dc;color:#694533;font-size:8px;font-weight:900;letter-spacing:.6px}.meta{display:grid;gap:5px;padding:9px 0}.meta div{display:grid;grid-template-columns:80px 1fr;gap:8px}.meta b{color:#806858;font-size:10px;text-transform:uppercase;letter-spacing:.35px}.meta span{font-weight:600;text-align:right}.section-title{margin:10px 0 0;padding:7px 0 5px;border-top:1px dashed #b9aaa0;color:#8c674f;font-size:9px;font-weight:900;letter-spacing:1px}table{width:100%;border-collapse:collapse}td{padding:9px 0;border-bottom:1px solid #e7ddd6;vertical-align:top}td:first-child{padding-right:8px}td:last-child{width:82px;text-align:right}td b{display:block;font-size:12px;line-height:1.35}td small{display:block;margin-top:2px;color:#837369;font-size:9.5px;line-height:1.3}.total{display:flex;align-items:center;justify-content:space-between;margin-top:10px;padding:9px 0;border-top:2px solid #4d372a;border-bottom:1px dashed #b9aaa0;font-size:11px;font-weight:800;letter-spacing:.25px}.total b{font-size:15px}.note{margin-top:10px;padding:8px 9px;border-left:3px solid #9b674c;background:#faf5f1;color:#624d40;font-size:10px;line-height:1.45}.foot{margin-top:16px;color:#8a786d;font-size:9px;line-height:1.55;text-align:center}.code{margin-top:7px;color:#4b382e;font:700 10px/1 monospace;letter-spacing:1.1px}@media print{body{padding:7mm 6mm 8mm}}</style></head><body><header class="brand"><span class="brand-mark">NT</span><h1>Năm Tháng Coffee</h1><p>PHIẾU PHA CHẾ · PHIẾU KHAY</p></header><hr class="rule"><div class="ticket-head"><b>#${escapeHtml(order.code)}</b><span>${escapeHtml(formatDateTime(order.createdAt))}</span></div><span class="status">${paymentState}</span><div class="meta"><div><b>Hình thức</b><span>${escapeHtml(orderType)}</span></div><div><b>Bàn</b><span>${escapeHtml(order.table?.name || 'Không áp dụng')}</span></div><div><b>Khách</b><span>${customer}</span></div><div><b>Thanh toán</b><span>${escapeHtml(payment)}</span></div>${order.deliveryAddress ? `<div><b>Địa chỉ</b><span>${escapeHtml(order.deliveryAddress)}</span></div>` : ''}</div><div class="section-title">CHI TIẾT MÓN</div><table>${lines}</table><div class="total"><span>TỔNG CỘNG</span><b>${money(order.total)}</b></div>${order.note ? `<div class="note"><b>GHI CHÚ:</b> ${escapeHtml(order.note)}</div>` : ''}<footer class="foot">Vui lòng kiểm tra món trước khi giao khách.<br>Cảm ơn bạn đã đồng hành cùng Năm Tháng.<div class="code">${escapeHtml(order.code)}</div></footer><script>window.onload=()=>window.print()<\/script></body></html>`);
  ticket.document.close();
  return true;
}

export default function BaristaQueue() {
  const { user } = useAuth();
  const navItems = staffNavForRole(user?.role);
  const [orders, setOrders] = useState(null);
  const [query, setQuery] = useState('');
  const [inventoryStatus, setInventoryStatus] = useState('checking');
  // { orderId, status } của thao tác đang chạy — lưu cả status để đúng nút hiện spinner,
  // vì "Hoàn thành" và "Hủy" nằm trên cùng 1 đơn nhưng phải hiện "Đang xử lý…" độc lập
  // nhau (trước đây cả 2 nút cùng dựa vào 1 biến advancingOrderId nên bấm Hủy lại làm nút
  // Hoàn thành nhảy sang "Đang xử lý…", gây hiểu nhầm là bấm nhầm nút).
  const [advancing, setAdvancing] = useState(null);
  const { push } = useToast();
  const confirm = useConfirm();

  const load = () => {
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
  };

  const checkInventory = async () => {
    setInventoryStatus('checking');
    try {
      const readiness = await api.get('/orders/kitchen-readiness');
      const ready = readiness?.inventoryReady === true;
      setInventoryStatus(ready ? 'ready' : 'unavailable');
      return ready;
    } catch {
      setInventoryStatus('unavailable');
      return false;
    }
  };

  useEffect(() => {
    load();
    checkInventory();
    // Realtime cập nhật gần như tức thời; polling ngắn là lớp an toàn khi trình duyệt vừa
    // mất/kết nối lại websocket đúng lúc khách tạo đơn. Không để hàng pha chế treo dữ liệu cũ.
    const refreshId = window.setInterval(load, 15000);
    return () => window.clearInterval(refreshId);
  }, []);
  useRealtime('/topic/kitchen', load);

  useEffect(() => {
    if (inventoryStatus !== 'unavailable') return undefined;
    const retryId = window.setInterval(checkInventory, 20000);
    return () => window.clearInterval(retryId);
  }, [inventoryStatus]);

  const grouped = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = (o) =>
      !term ||
      o.code.toLowerCase().includes(term) ||
      (o.items || []).some((i) => i.productName.toLowerCase().includes(term));
    const g = { CREATED: [], CONFIRMED: [], PREPARING: [], READY: [] };
    (orders || []).forEach((o) => {
      if (!matches(o)) return;
      // One table bill may contain drinks that were served earlier and a new round
      // of drinks. Only show the current kitchen items so older drinks are never remade.
      Object.keys(g).forEach((status) => {
        // MỚI (Sẵn sàng phục vụ chỉ hiện trong ngày): cột này trước đây giữ nguyên đơn
        // READY vô thời hạn — đơn nào lỡ không ai bấm phục vụ sẽ nằm lì nhiều ngày, làm
        // rối bảng pha chế. Đơn tại bàn giờ tự động chuyển sang phục vụ ngay khi pha xong
        // (xem OrderService.transition), nên còn nằm ở đây quá 1 ngày nghĩa là đơn tồn
        // đọng — không cần pha chế quan tâm nữa, chỉ hiện đơn hôm nay để bảng luôn gọn.
        if (status === 'READY' && !isTodayVN(o.createdAt)) return;
        const kitchenItems = (o.items || []).filter((item) => item.itemStatus === status);
        if (kitchenItems.length > 0) g[status].push({ ...o, items: kitchenItems });
      });
    });
    return g;
  }, [orders, query]);

  // MỚI (lịch sử pha chế hôm nay): đơn tại bàn giờ nhảy thẳng READY → SERVED nên không còn
  // đứng ở cột "Sẵn sàng phục vụ" để xem lại — mục này dùng readyAt (ghi 1 lần duy nhất lúc
  // pha xong, xem OrderService.transition()) để liệt kê MỌI đơn đã pha xong trong hôm nay,
  // bất kể hiện tại đã SERVED hay COMPLETED, để cuối ngày xem lại được đầy đủ.
  const readyHistory = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = (o) =>
      !term ||
      o.code.toLowerCase().includes(term) ||
      (o.items || []).some((i) => i.productName.toLowerCase().includes(term));
    return (orders || [])
      .filter((o) => o.readyAt && isTodayVN(o.readyAt) && matches(o))
      .slice()
      .sort((a, b) => new Date(b.readyAt) - new Date(a.readyAt));
  }, [orders, query]);

  const advance = async (orderId, status) => {
    if (advancing) return;
    setAdvancing({ orderId, status });
    try {
      if (status === 'PREPARING') {
        const inventoryReady = await checkInventory();
        if (!inventoryReady) {
          push('Kho nguyên liệu chưa sẵn sàng. Hệ thống chưa chuyển đơn sang pha chế; hãy kiểm tra lại sau ít phút.', 'error');
          return;
        }
      }
      await api.patch(`/orders/${orderId}/status`, null, { value: status });
      push(
        status === 'CONFIRMED' ? 'Đã xác nhận đơn'
          : status === 'PREPARING' ? 'Bắt đầu pha chế'
          : status === 'CANCELLED' ? 'Đã huỷ đơn — nguyên liệu đã được hoàn lại kho'
          : 'Món đã sẵn sàng',
        'success'
      );
      load();
    } catch (err) {
      const inventoryConnectionError = status === 'PREPARING' && err.status === 401 && /yêu cầu.*đăng nhập/i.test(err.message || '');
      push(inventoryConnectionError
        ? 'Tạm thời chưa thể kiểm tra tồn kho. Vui lòng thử lại.'
        : (err.message || 'Không thể cập nhật'), 'error');
    } finally {
      setAdvancing(null);
    }
  };

  // Huỷ khi bấm nhầm "Bắt đầu pha chế": xác nhận lại rõ ràng vì đây là hành động khó undo
  // (đơn quay về trạng thái đã huỷ, khách sẽ thấy đơn bị huỷ) — chỉ dùng khi CHƯA pha món.
  const cancelOrder = async (order) => {
    if (advancing) return;
    const hasNotStarted = (order.items || []).every((item) => item.itemStatus === 'CONFIRMED');
    const confirmed = await confirm({
      title: `Huỷ đơn #${order.code}?`,
      message: hasNotStarted
        ? 'Đơn chưa được pha. Khi xác nhận, đơn sẽ được hủy và nguyên liệu được hoàn lại kho.'
        : 'Chỉ hủy khi món chưa được pha. Đơn sẽ chuyển sang đã hủy và nguyên liệu được hoàn lại kho.',
      tone: 'danger',
      confirmLabel: 'Huỷ đơn',
    });
    if (!confirmed) return;
    advance(order.id, 'CANCELLED');
  };

  if (orders === null) return <StaffShell navItems={navItems}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Hàng chờ pha chế</h1>
        </div>
      </div>
      {inventoryStatus === 'checking' && <p className="muted" style={{ marginTop: 10 }}><LoaderCircle className="spin" size={14} /> Đang kết nối kho nguyên liệu…</p>}
      {inventoryStatus === 'unavailable' && (
        <div className="form-error" style={{ marginTop: 10 }}>
          Kho nguyên liệu chưa phản hồi. Đơn sẽ không bị chuyển trạng thái khi kho chưa sẵn sàng.
          <button type="button" className="link-btn" onClick={checkInventory}>Kiểm tra lại</button>
        </div>
      )}

      <div className="list-search" style={{ marginTop: 18 }}>
        <Search size={15} />
        <input placeholder="Tìm theo mã đơn hoặc tên món..." value={query} onChange={(e) => setQuery(e.target.value)} />{query && (
  <button type="button" className="input-clear-btn" onClick={() => setQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
    <X size={13} />
  </button>
)}
      </div>

      <div className="barista-columns">
        {COLUMNS.map((col) => {
          const Icon = col.icon;
          return (
          <section className={`barista-lane is-${col.status.toLowerCase()}`} key={col.status}>
            <div className="barista-lane-head">
              <span className="barista-lane-icon"><Icon size={18} strokeWidth={2.2} /></span>
              <div><h2>{col.title}</h2><p>{col.status === 'CREATED' ? 'Chờ quán xác nhận' : col.status === 'CONFIRMED' ? 'Cần bắt đầu pha' : col.status === 'PREPARING' ? 'Đang được chuẩn bị' : 'Chờ nhân viên giao món'}</p></div>
              <strong>{grouped[col.status].length}</strong>
            </div>
            <div className="barista-lane-list">
              {grouped[col.status].length === 0 && <div className="barista-empty"><Icon size={22} /><span>Chưa có đơn</span></div>}
              {grouped[col.status].map((o) => (
                <div className="order-card" key={o.id}>
                  <div className="order-top">
                    <h3 style={{ margin: 0 }}>
                      #{o.code} <small>{o.table?.name || ORDER_TYPE_LABEL[o.orderType] || ''}</small>
                    </h3>
                  </div>
                  <p className="muted" style={{ fontSize: 11, margin: '4px 0 8px' }}>
                    {formatDateTime(o.createdAt)} · {ORDER_TYPE_LABEL[o.orderType] || 'Chưa xác định'}
                  </p>
                  <div className="barista-order-info">
                    <span>Bàn: <b>{o.table?.name || 'Không áp dụng'}</b></span>
                    <span>{paymentDisplay(o)}</span>
                    {(o.customerName || o.customerPhone) && <span>Khách: {[o.customerName, o.customerPhone].filter(Boolean).join(' · ')}</span>}
                  </div>
                  {o.items.map((i) => (
                    <div className="order-line" key={i.id}>
                      <span>
                        {i.quantity} × {i.productName} {i.size ? `(${i.size})` : ''} {i.toppings ? `+ ${i.toppings}` : ''}
                        <ItemPreferences item={i} />
                      </span>
                      <span className="meta">{money(i.lineTotal)}</span>
                    </div>
                  ))}
                  <div className="barista-order-total"><span>Tổng đơn</span><b>{money(o.total)}</b></div>
                  {o.note && <p className="warning" style={{ fontSize: 12, marginTop: 8 }}>Ghi chú: {o.note}</p>}
                  <footer>
                    <button className="ghost" onClick={() => { if (!printTicket(o)) push('Trình duyệt đang chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.', 'error'); }}><Printer size={14} /> In phiếu</button>
                    {col.cancelAction && (
                      <button className="danger" disabled={advancing?.orderId === o.id} onClick={() => cancelOrder(o)}>
                        {advancing?.orderId === o.id && advancing?.status === col.cancelAction && <LoaderCircle className="spin" size={14} />}
                        {advancing?.orderId === o.id && advancing?.status === col.cancelAction ? 'Đang huỷ…' : col.cancelLabel}
                      </button>
                    )}
                    {col.action && (
                      <button disabled={advancing?.orderId === o.id} onClick={() => advance(o.id, col.action)}>
                        {advancing?.orderId === o.id && advancing?.status === col.action && <LoaderCircle className="spin" size={14} />}
                        {advancing?.orderId === o.id && advancing?.status === col.action ? 'Đang xử lý…' : col.actionLabel}
                      </button>
                    )}
                  </footer>
                </div>
              ))}
            </div>
          </section>
          );
        })}
      </div>

      <section className="barista-history">
        <div className="barista-history-head">
          <div><h2>Đã pha xong hôm nay</h2></div>
          <b>{readyHistory.length} đơn</b>
        </div>
        {readyHistory.length === 0 ? (
          <div className="barista-history-empty"><CheckCircle2 size={20} /><span>Chưa có đơn hoàn tất hôm nay</span></div>
        ) : (
        <div className="barista-history-list">
          {readyHistory.map((o) => (
            <div className="order-card" key={o.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <b>#{o.code}</b> <small className="muted">{o.table?.name || ORDER_TYPE_LABEL[o.orderType] || ''}</small>
                <p className="muted" style={{ fontSize: 11, margin: '4px 0 0' }}>Pha xong lúc {formatDateTime(o.readyAt)}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>{money(o.total)}</span>
                <StatusPill status={o.status} />
              </div>
            </div>
          ))}
        </div>
        )}
      </section>
    </StaffShell>
  );
}
