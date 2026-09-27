import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { TABLE_STATUS_LABEL, BOOKING_STATUS_LABEL } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useRealtime } from '../../lib/ws';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { LoaderCircle, X} from 'lucide-react';
import Loading from '../../components/Loading';
import './table-reservation.css';
import './table-reservation-polish.css';
import './table-reservation-floorplan.css';
import './table-reservation-feedback.css';

// MỞ RỘNG (đặt bàn theo khung giờ): trang này trước đây chọn bàn theo trạng thái sống
// (AVAILABLE/RESERVED/...) áp dụng chung cho cả ngày. Giờ khách chọn ngày + giờ bắt đầu +
// thời lượng (1-4 giờ) + số khách TRƯỚC, hệ thống tính giờ kết thúc và chỉ cho chọn những
// bàn THỰC SỰ trống suốt khung giờ đó (qua /reservations/search-tables) — một bàn có thể
// vẫn "còn trống" ngay bây giờ nhưng đã có khách khác đặt đúng khung giờ khách muốn.
const today = new Date().toISOString().slice(0, 10);
const floorCopy = { 1: ['Tầng 1 · Học tập', 'Gần quầy bar, thuận tiện lấy nước và học nhóm ngắn.'], 2: ['Tầng 2 · Học tập', 'Yên tĩnh, nhiều ánh sáng tự nhiên và gần kệ sách.'], 3: ['Tầng 3 · Làm việc', 'Bàn dài, ổ cắm riêng và booth gọi điện.'], 4: ['Tầng 4 · Làm việc', 'Không gian họp nhỏ, pantry và khu làm việc chung.'], 5: ['Tầng 5 · Gặp gỡ', 'Sofa lounge, phù hợp những cuộc trò chuyện riêng tư.'], 6: ['Tầng 6 · Gặp gỡ', 'Sân thượng thoáng, đón gió và ngắm hoàng hôn.'] };
const floorPlan = { 1: { zone: 'Quầy bar & nhận món', detail: 'Lối vào chính · tiện lấy nước', access: 'Cửa chính', side: 'Quầy bánh', stairs: 'Cầu thang\nthang máy', window: 'Cửa kính mặt tiền' }, 2: { zone: 'Khu học yên tĩnh', detail: 'Ánh sáng dịu · kệ sách', access: 'Hành lang tầng 2', side: 'Kệ sách', stairs: 'Cầu thang\nthang máy', window: 'Cửa sổ dài' }, 3: { zone: 'Bàn dài làm việc', detail: 'Ổ cắm tại mỗi bàn', access: 'Hành lang tầng 3', side: 'Phone booth', stairs: 'Cầu thang\nthang máy', window: 'Cửa sổ dài' }, 4: { zone: 'Khu làm việc chung', detail: 'Gần pantry · hợp họp nhỏ', access: 'Hành lang tầng 4', side: 'Pantry', stairs: 'Cầu thang\nthang máy', window: 'Cửa sổ dài' }, 5: { zone: 'Sofa lounge', detail: 'Không gian trò chuyện ấm cúng', access: 'Hành lang tầng 5', side: 'Góc sách', stairs: 'Cầu thang\nthang máy', window: 'Cửa sổ panorama' }, 6: { zone: 'Sân thượng gặp gỡ', detail: 'Bàn ngoài trời · đón hoàng hôn', access: 'Cửa kính ra sân thượng', side: 'Quầy nước nhỏ', stairs: 'Cầu thang\nthang máy', window: 'Lan can kính' } };
// Sơ đồ phải dùng đúng mã bàn đang vận hành (T01, T02...) để khách không bị
// nhầm giữa sơ đồ trực quan và danh sách bàn ở bên phải.
const mapTableCode = (table) => `T${String(table.code || table.name || '').replace(/\D/g, '').padStart(2, '0')}`;
const ALL_FLOORS = [1, 2, 3, 4, 5, 6];
const DURATIONS = [1, 2, 3, 4];
const TIME_OPTIONS = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
const GUEST_OPTIONS = Array.from({ length: 20 }, (_, index) => index + 1);
const ACTIVE_DINE_IN_ORDER_STATUSES = new Set(['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);
const normalizeTableCode = (value) => {
  const digits = String(value || '').match(/\d+/)?.[0];
  return digits ? `T${digits.padStart(2, '0')}` : null;
};
const currentDineInOrder = (orders, currentTableCode) => {
  const normalizedCurrentTable = normalizeTableCode(currentTableCode);
  if (!normalizedCurrentTable) return null;
  return (orders || []).find((order) =>
    order.orderType === 'DINE_IN' &&
    ACTIVE_DINE_IN_ORDER_STATUSES.has(order.status) &&
    normalizeTableCode(order.table?.code || order.table?.name) === normalizedCurrentTable
  ) || null;
};
// Barista xác nhận bắt đầu pha sẽ chuyển đơn hoặc ít nhất một món sang PREPARING.
// Đừng chỉ dựa vào trạng thái tổng của bill vì đơn có thể chứa các món ở các bước khác nhau.
const isBrewingOrder = (order) => order?.status === 'PREPARING'
  || (order?.items || []).some((item) => item.itemStatus === 'PREPARING');
const reservationTableCode = (reservation) =>
  reservation?.tableCode || reservation?.tableName?.match(/T\d+/i)?.[0]?.toUpperCase() || null;

// Cộng số giờ vào 1 mốc "HH:mm" dạng chuỗi để hiển thị xem trước giờ kết thúc, không cần
// dựng Date đầy đủ (khớp cách backend tính LocalDateTime.plusHours nhưng chỉ để hiển thị).
function addHoursToTime(time, hours) {
  const [h, m] = (time || '0:0').split(':').map(Number);
  const total = h * 60 + m + hours * 60;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

// endTime từ server là chuỗi LocalDateTime "yyyy-MM-ddTHH:mm:ss" không kèm múi giờ — chỉ
// cần cắt trực tiếp phần HH:mm, không cần parse Date (tránh lệch múi giờ trình duyệt).
function formatHHmm(isoLike) {
  if (!isoLike || isoLike.length < 16) return '';
  return isoLike.slice(11, 16);
}

function FloorPlan({ floor, tables, selectedId, candidateIds, reservation, currentOrderTableCode, canSelect, onSelect }) {
  const meta = floorPlan[floor] || floorPlan[1];
  return (
    <section className="reservation-intro reservation-floorplan">
      <div className="floorplan-title">
        <span>SƠ ĐỒ KHÔNG GIAN</span>
        <b>NĂM THÁNG COFFEE</b>
      </div>
      <div className="floorplan-level">
        <strong>{floorCopy[floor]?.[0]}</strong>
      </div>
      <div className={`floorplan-frame floor-${floor}`} aria-label={`Sơ đồ ${floorCopy[floor]?.[0]}`}>
        <div className="plan-window plan-window-top">{meta.window}</div>
        <div className="plan-window plan-window-side">CỬA SỔ</div>
        <div className="plan-side-zone">{meta.side}</div>
        <div className="plan-zone">
          <b>{meta.zone}</b>
          <span>Khu vực chung</span>
        </div>
        <div className={`plan-tables layout-${floor}`} aria-label="Các bàn trên tầng">
          {tables.map((table) => {
            const isCurrentReservationTable = table.id === reservation?.tableId;
            const isCurrentOrderTable = !reservation && mapTableCode(table) === currentOrderTableCode;
            const isCurrentTable = isCurrentReservationTable || isCurrentOrderTable;
            const visuallyAvailable = !isCurrentTable && candidateIds.has(table.id);
            const selectable = canSelect && visuallyAvailable;
            const active = selectedId === table.id && !isCurrentTable;
            return (
              <button
                key={table.id}
                type="button"
                disabled={!selectable}
                onClick={() => onSelect(table)}
                className={`${active ? 'selected ' : ''}${isCurrentTable ? 'unavailable current-position' : !visuallyAvailable ? 'unavailable' : ''}`}
                title={isCurrentTable ? `${table.name} · Vị trí hiện tại` : `${table.name} · ${TABLE_STATUS_LABEL[table.status] || 'Trống'}`}
              >
                <b>{mapTableCode(table)}</b>
                <small>{table.capacity} chỗ</small>
              </button>
            );
          })}
        </div>
        <div className="plan-stairs">
          {meta.stairs.split('\n').map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
        <div className="plan-access">↕&nbsp; {meta.access}</div>
      </div>
    </section>
  );
}

function CurrentReservationCard({ reservation }) {
  return (
    <section className="reservation-intro reservation-current-card">
      <span>LỊCH HẸN CỦA BẠN</span>
      <h1>{reservation.tableName}</h1>
      <p>{floorCopy[reservation.floor]?.[0]} · {reservation.guests} khách</p>
      <div className="reservation-current-time">
        <b>{reservation.date}</b>
        <strong>{reservation.time} – {formatHHmm(reservation.endTime)}</strong>
      </div>
      <p className="reservation-current-status">{BOOKING_STATUS_LABEL[reservation.status] || reservation.status}</p>
    </section>
  );
}

function CurrentDineInCard({ order, tableCode }) {
  const tableName = order?.table?.name || (tableCode ? `Bàn ${tableCode}` : 'bàn hiện tại');
  return (
    <section className="reservation-intro reservation-current-card">
      <span>PHIÊN GỌI MÓN HIỆN TẠI</span>
      <h1>{tableName}</h1>
      <p>Bạn đang dùng bàn này và đơn hàng chưa hoàn tất.</p>
      <div className="reservation-current-time">
        <b>ĐỂ ĐẶT BÀN KHÁC</b>
        <strong>Hoàn tất phiên hiện tại</strong>
      </div>
      <p className="reservation-current-status">Vui lòng thanh toán hoặc nhờ nhân viên kết thúc phiên trước.</p>
    </section>
  );
}

export default function TableReservation() {
  const { push } = useToast();
  const confirm = useConfirm();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { tableCode, setTableCode, setFulfillment } = useCart();
  const [tables, setTables] = useState([]);
  const [activeDineInOrder, setActiveDineInOrder] = useState(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [floor, setFloor] = useState(1);
  const [selected, setSelected] = useState(null);
  const [reservation, setReservation] = useState(null);
  const [candidateIds, setCandidateIds] = useState(new Set());
  const [form, setForm] = useState({ name: '', phone: '', date: today, time: '18:00', durationHours: '1', guests: '2', note: '' });
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderHandledFor, setReminderHandledFor] = useState(null);
  const [switchPrompt, setSwitchPrompt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingContact, setEditingContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [changingTable, setChangingTable] = useState(false);
  const editFormRef = useRef(null);
  const reservationStorageKey = user ? `namthang.reservation.${user.id}` : null;

  const loadTables = () =>
    !user ? Promise.resolve() :
    api
      .get('/tables/available')
      .then((list) => setTables(Array.isArray(list) ? list : []))
      .catch(() => setTables([]));

  const loadActiveDineInOrder = () =>
    !user ? Promise.resolve() :
    api.get('/orders/mine')
      .then((list) => setActiveDineInOrder(currentDineInOrder(list, tableCode)))
      .catch(() => setActiveDineInOrder(null));

  const loadReservation = (code) =>
    !user ? Promise.resolve() :
    api
      .get(`/reservations/${code}`)
      .then(setReservation)
      .catch(() => {
        if (reservationStorageKey) localStorage.removeItem(reservationStorageKey);
        // Mã cũ từng dùng chung mọi tài khoản trên cùng trình duyệt; bỏ nó để không
        // bao giờ khiến khách mới thấy nhầm lượt đặt của người trước.
        localStorage.removeItem('namthang.reservation');
        setReservation(null);
      });

  const loadCandidates = () => {
    if (!user || !form.date || !form.time || !form.durationHours || !form.guests) return;
    api
      .get('/reservations/search-tables', { date: form.date, time: form.time, durationHours: form.durationHours, guests: form.guests })
      .then((list) => setCandidateIds(new Set((list || []).map((t) => t.id))))
      .catch(() => setCandidateIds(new Set()));
  };

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setContextLoading(false);
      return undefined;
    }
    setContextLoading(true);
    loadTables();

    // Đơn tại quán và lịch hẹn đều quyết định màn hình chính. Chờ cả hai API xong rồi
    // mới render để không hiện thẻ lịch hẹn trước, sau đó lại nhảy sang thẻ phiên gọi món.
    const loadContext = async () => {
      const [ordersResult, reservationResult] = await Promise.allSettled([
        api.get('/orders/mine'),
        api.get('/reservations/mine/active'),
      ]);
      if (cancelled) return;

      const customerOrders = ordersResult.status === 'fulfilled' ? ordersResult.value : [];
      setActiveDineInOrder(currentDineInOrder(customerOrders, tableCode));

      let current = reservationResult.status === 'fulfilled' ? reservationResult.value : null;
      if (!current && reservationResult.status === 'rejected') {
        const code = localStorage.getItem(reservationStorageKey);
        if (code) {
          try {
            current = await api.get(`/reservations/${code}`);
          } catch {
            localStorage.removeItem(reservationStorageKey);
            localStorage.removeItem('namthang.reservation');
          }
        }
      }
      if (cancelled) return;
      setReservation(current || null);
      if (current?.code) localStorage.setItem(reservationStorageKey, current.code);
      else localStorage.removeItem(reservationStorageKey);
      setContextLoading(false);
    };
    loadContext();
    return () => { cancelled = true; };
  }, [user, reservationStorageKey, tableCode]);

  // Mã bàn trong menu không phải dữ liệu riêng: khi khách có một đặt chỗ đang hiệu lực,
  // đặt chỗ là nguồn sự thật. Ghi đè mã cũ còn trong localStorage (ví dụ T02) bằng đúng
  // bàn đã đặt (ví dụ T15), để gọi món và đặt bàn không thể hiển thị hai bàn khác nhau.
  useEffect(() => {
    if (!user || activeDineInOrder || !reservation || ['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(reservation.status)) return;
    const code = reservationTableCode(reservation);
    if (code && code !== tableCode) {
      setTableCode(code);
      setFulfillment({ orderType: 'DINE_IN' });
    }
  }, [activeDineInOrder, reservation, setFulfillment, setTableCode, tableCode, user]);

  // Khi vừa đăng nhập, phải tải lại danh sách bàn cho chính tài khoản này; không giữ
  // candidate của phiên khách vãng lai hoặc của tài khoản vừa đăng xuất.
  useEffect(loadCandidates, [form.date, form.time, form.durationHours, form.guests, user]);

  const refreshAll = () => {
    if (!user) return;
    loadTables();
    loadActiveDineInOrder();
    loadCandidates();
    if (reservation?.code) loadReservation(reservation.code);
  };
  useRealtime('/topic/tables', refreshAll);
  useRealtime('/topic/orders', refreshAll);

  // Khi server đã đánh dấu reminderSent (job quét mỗi phút, xem ReservationReminderService)
  // và đặt bàn đang USING, tự bật lời nhắc gia hạn — chỉ 1 lần cho mỗi lượt hết giờ (đánh dấu
  // bằng cặp code+endTime, vì endTime đổi sau mỗi lần gia hạn thành công nên sẽ nhắc lại đúng
  // lúc gần hết giờ lần tiếp theo).
  useEffect(() => {
    if (reservation && reservation.status === 'USING' && reservation.reminderSent) {
      const marker = `${reservation.code}:${reservation.endTime}`;
      if (reminderHandledFor !== marker) setReminderOpen(true);
    } else {
      setReminderOpen(false);
    }
  }, [reservation, reminderHandledFor]);

  const floors = useMemo(() => ALL_FLOORS, []);
  const shown = tables.filter((table) => (table.floor || 1) === floor);
  const previewEnd = form.time && form.durationHours ? addHoursToTime(form.time, +form.durationHours) : '';
  const activeReservation = reservation && !['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(reservation.status) ? reservation : null;
  // Sau khi lưu, selected được xóa để form đóng; vẫn phải giữ màu đen cho bàn vừa
  // đặt trong sơ đồ để khách nhìn thấy kết quả cập nhật ngay.
  const selectedTableId = selected?.id ?? activeReservation?.tableId ?? null;
  const showTablePicker = !activeReservation || changingTable;

  // Sau khi bấm "Sửa đặt bàn", form có thể vừa được React render nên cuộn ở effect
  // để người dùng luôn nhìn thấy phần cần chỉnh ngay, kể cả màn hình điện thoại dài.
  useEffect(() => {
    if (editing && selected && editFormRef.current) {
      editFormRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [editing, selected]);

  // Thay đổi ngày/giờ/thời lượng có thể làm bàn cũ không còn trống. Không được giữ
  // bàn đó trong form, vì khách sẽ tưởng vẫn đặt được dù danh sách đã cập nhật.
  useEffect(() => {
    if (!selected || !changingTable) return;
    const isCurrentReservationTable = activeReservation?.tableId === selected.id;
    if (!candidateIds.has(selected.id) && !isCurrentReservationTable) setSelected(null);
  }, [activeReservation?.tableId, candidateIds, changingTable, selected]);

  const select = (table) => {
    const selectable = (!activeReservation || changingTable) && (candidateIds.has(table.id) || (changingTable && reservation?.tableId === table.id && reservation.canModify));
    if (!selectable) return;
    if (selected?.id === table.id) {
      setSelected(null);
      return;
    }
    setSelected(table);
  };

  const change = (key) => (event) => {
    const value = event.target.value;

    // Không giữ một bàn đã chọn nhưng không còn đủ chỗ sau khi khách đổi số người.
    // Nếu vẫn giữ trạng thái "Đã chọn" trong trường hợp này, khách rất dễ nghĩ
    // rằng T02 vẫn đặt được dù nút bàn đã bị vô hiệu hoá ở sơ đồ.
    if (key === 'guests' && selected && Number(selected.capacity) < Number(value)) {
      setSelected(null);
      push(`${selected.name} chỉ có ${selected.capacity} chỗ, không phù hợp với ${value} khách. Vui lòng chọn bàn khác.`, 'info');
    }

    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!user) {
      navigate('/dang-nhap', { state: { from: { pathname: '/dat-ban' } } });
      return;
    }
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      const body = { ...form, tableId: selected.id, durationHours: +form.durationHours, guests: +form.guests, currentTableCode: tableCode || null };
      const result = activeReservation && activeDineInOrder && changingTable
        ? await api.post(`/reservations/${activeReservation.code}/move-table`, undefined, { tableId: selected.id })
        : activeReservation && activeReservation.canModify
          ? await api.patch(`/reservations/${activeReservation.code}`, body)
          : await api.post('/reservations', body);
      setReservation(result);
      localStorage.setItem(reservationStorageKey, result.code);
      if (activeReservation && activeDineInOrder && changingTable) {
        setTableCode(result.tableCode);
        setFulfillment({ orderType: 'DINE_IN' });
      }
      push(activeReservation ? (changingTable ? 'Đã đổi vị trí bàn' : 'Lưu thay đổi thành công') : `Đặt bàn thành công. Mã đặt bàn: ${result.code}`, 'success');
      setSelected(null);
      setEditing(false);
      setChangingTable(false);
      loadTables();
      loadCandidates();
      // Sau khi lưu, phần mã đặt bàn và trạng thái nằm ở đầu trang. Đưa khách về đúng
      // vị trí đó thay vì để họ kẹt ở cuối form, tưởng rằng thao tác chưa hoàn tất.
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }));
    } catch (error) {
      push(error.message || 'Không thể đặt bàn', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const edit = (mode = 'details') => {
    if (!activeReservation || (!activeReservation.canModify && !(activeDineInOrder && mode === 'table'))) return;
    if (mode === 'table' && changingTable) {
      setEditing(false);
      setChangingTable(false);
      setSelected(null);
      return;
    }
    const table = tables.find((item) => item.id === activeReservation.tableId) || {
      id: activeReservation.tableId,
      name: activeReservation.tableName,
      capacity: activeReservation.guests,
      floor: activeReservation.floor,
      status: 'AVAILABLE',
    };
    setEditingContact(false);
    setEditing(true);
    setChangingTable(mode === 'table');
    // Không tự chọn bàn hiện tại khi mở đổi vị trí: bàn đó bị khoá/mờ và khách phải
    // bấm rõ một bàn mới trước khi form xác nhận xuất hiện.
    setSelected(mode === 'table' ? null : table);
    setFloor(activeReservation.floor);
    setForm({
      name: activeReservation.name,
      phone: activeReservation.phone,
      date: activeReservation.date,
      time: activeReservation.time,
      durationHours: String(activeReservation.durationHours || 1),
      guests: String(activeReservation.guests),
      note: activeReservation.note || '',
    });
  };

  const startTableChange = () => {
    if (isBrewingOrder(activeDineInOrder)) {
      push('Đơn đã được xác nhận pha chế. Vui lòng báo nhân viên hỗ trợ đổi vị trí để tránh giao nhầm món.', 'error');
      return;
    }
    edit('table');
  };

  const startContactEdit = () => {
    if (!activeReservation) return;
    if (editingContact) {
      setEditingContact(false);
      return;
    }
    setEditing(false);
    setChangingTable(false);
    setSelected(null);
    setForm((current) => ({
      ...current,
      name: activeReservation.name || '',
      phone: activeReservation.phone || '',
      note: activeReservation.note || '',
    }));
    setEditingContact(true);
  };

  const saveContact = async (event) => {
    event.preventDefault();
    if (!activeReservation || savingContact) return;
    setSavingContact(true);
    try {
      const result = await api.patch(`/reservations/${activeReservation.code}/contact`, {
        name: form.name,
        phone: form.phone,
        note: form.note,
      });
      setReservation(result);
      setEditingContact(false);
      push('Đã cập nhật thông tin đặt bàn', 'success');
    } catch (error) {
      push(error.message || 'Không thể cập nhật thông tin', 'error');
    } finally {
      setSavingContact(false);
    }
  };

  const cancel = async () => {
    if (cancelling || !activeReservation) return;
    if (!(await confirm({ message: 'Bạn có chắc muốn huỷ đặt bàn này không?', tone: 'danger', confirmLabel: 'Huỷ đặt bàn' }))) return;
    setCancelling(true);
    try {
      const cancelledTableCode = normalizeTableCode(reservationTableCode(activeReservation));
      await api.del(`/reservations/${activeReservation.code}`);
      setReservation(null);
      if (!activeDineInOrder && normalizeTableCode(tableCode) === cancelledTableCode) setTableCode(null);
      localStorage.removeItem(reservationStorageKey);
      setSelected(null);
      setEditing(false);
      setChangingTable(false);
      loadTables();
      loadCandidates();
      push('Đã hủy đặt bàn', 'success');
    } catch (error) {
      push(error.message || 'Không thể hủy bàn', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const closeReminder = (markHandled) => {
    if (markHandled && reservation) setReminderHandledFor(`${reservation.code}:${reservation.endTime}`);
    setReminderOpen(false);
  };

  const requestExtend = async () => {
    if (!reservation) return;
    setBusy(true);
    try {
      const result = await api.post(`/reservations/${reservation.code}/extend`);
      closeReminder(true);
      if (result.result === 'EXTENDED') {
        setReservation(result.reservation);
        push(result.message, 'success');
      } else if (result.result === 'SWITCH_SUGGESTED') {
        setReservation(result.reservation);
        setSwitchPrompt({ message: result.message, suggestedTable: result.suggestedTable });
      } else {
        setReservation(result.reservation);
        push(result.message, 'error');
      }
    } catch (error) {
      push(error.message || 'Không thể gia hạn', 'error');
    } finally {
      setBusy(false);
    }
  };

  const declineExtend = () => closeReminder(true);

  const confirmSwitch = async () => {
    if (!reservation || !switchPrompt?.suggestedTable) return;
    setBusy(true);
    try {
      const result = await api.post(`/reservations/${reservation.code}/switch-table`, undefined, { tableId: switchPrompt.suggestedTable.id });
      setReservation(result.reservation);
      push(result.message, 'success');
    } catch (error) {
      push(error.message || 'Không thể chuyển bàn', 'error');
    } finally {
      setSwitchPrompt(null);
      setBusy(false);
      loadTables();
    }
  };

  const declineSwitch = () => setSwitchPrompt(null);

  if (authLoading) return null;
  if (!user) {
    return (
      <main className="reservation-page">
        <section className="reservation-login-required">
          <span>ĐẶT BÀN THÀNH VIÊN</span>
          <h1>Đăng nhập để đặt bàn</h1>
          <p>Đặt bàn chỉ dành cho khách có tài khoản. Điều này giúp bạn quản lý, sửa hoặc hủy đúng lượt đặt của mình.</p>
          <button className="btn dark" onClick={() => navigate('/dang-nhap', { state: { from: { pathname: '/dat-ban' } } })}>Đăng nhập để tiếp tục</button>
        </section>
      </main>
    );
  }
  if (contextLoading) {
    return (
      <main className="reservation-page">
        <Loading label="Đang đồng bộ phiên gọi món và lịch đặt bàn..." />
      </main>
    );
  }

  return (
    <main className="reservation-page">
      {changingTable ? (
        <FloorPlan floor={floor} tables={shown} selectedId={selectedTableId} candidateIds={candidateIds} reservation={activeReservation} currentOrderTableCode={tableCode?.toUpperCase()} canSelect={showTablePicker} onSelect={select} />
      ) : activeReservation ? (
        <CurrentReservationCard reservation={activeReservation} />
      ) : activeDineInOrder ? (
        <CurrentDineInCard order={activeDineInOrder} tableCode={tableCode} />
      ) : (
        <FloorPlan floor={floor} tables={shown} selectedId={selectedTableId} candidateIds={candidateIds} reservation={activeReservation} currentOrderTableCode={tableCode?.toUpperCase()} canSelect={showTablePicker} onSelect={select} />
      )}
      <section className="reservation-booking">
        {activeReservation && (
          <div className="reservation-manage">
            <b>Mã đặt bàn: {activeReservation.code}</b>
            <span>
              {activeReservation.tableName} · {floorCopy[activeReservation.floor]?.[0]} · {activeReservation.time} – {formatHHmm(activeReservation.endTime)}
            </span>
            <span className="reservation-status-line">Trạng thái: {BOOKING_STATUS_LABEL[activeReservation.status] || activeReservation.status}</span>
            {activeDineInOrder ? (
              <div>
                <button onClick={startContactEdit}>Sửa thông tin</button>
                <button onClick={startTableChange}>Đổi vị trí</button>
                <button onClick={cancel} disabled={cancelling}>
                  {cancelling && <LoaderCircle className="spin" size={14} />} {cancelling ? 'Đang hủy…' : 'Hủy bàn'}
                </button>
              </div>
            ) : activeReservation.canModify ? (
              <div>
                <button onClick={() => edit('details')}>Sửa thông tin</button>
                <button onClick={() => edit('table')}>Đổi vị trí</button>
                <button onClick={cancel} disabled={cancelling}>
                  {cancelling && <LoaderCircle className="spin" size={14} />} {cancelling ? 'Đang hủy…' : 'Hủy bàn'}
                </button>
              </div>
            ) : (
              <small>
                {activeReservation.status === 'USING'
                  ? `Bạn đang sử dụng bàn đến ${formatHHmm(activeReservation.endTime)}.`
                  : 'Đặt bàn đã được quán xử lý, không thể tự sửa/hủy trực tuyến nữa.'}
              </small>
            )}
          </div>
        )}

        {activeDineInOrder && activeReservation && editingContact && (
          <form className={`reservation-form ${savingContact ? 'is-submitting' : ''}`} onSubmit={saveContact} aria-busy={savingContact}>
            <div>
              <span>CHỈNH SỬA THÔNG TIN</span>
              <h2>Cập nhật thông tin liên hệ</h2>
              <p>Phiên gọi món đang diễn ra nên bàn, thời gian và số khách được giữ nguyên.</p>
            </div>
            <label>
              Họ và tên
              <span className="clearable-wrap"><input required value={form.name} onChange={change('name')} />{form.name && (
  <button type="button" className="input-clear-btn" onClick={() => change('name')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </label>
            <label>
              Số điện thoại
              <span className="clearable-wrap"><input required value={form.phone} onChange={change('phone')} />{form.phone && (
  <button type="button" className="input-clear-btn" onClick={() => change('phone')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </label>
            <label>
              Nhắn quán
              <span className="clearable-wrap clearable-wrap-top"><textarea rows="3" value={form.note} onChange={change('note')} />{form.note && (
  <button type="button" className="input-clear-btn" onClick={() => change('note')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </label>
            <button className="primary" disabled={savingContact} aria-busy={savingContact}>
              {savingContact ? 'Đang lưu thay đổi…' : 'Lưu thay đổi'}
            </button>
            <button type="button" className="reservation-cancel-edit" onClick={() => setEditingContact(false)} disabled={savingContact}>
              Quay lại
            </button>
          </form>
        )}

        {activeDineInOrder && !activeReservation && (
          <div className="reservation-manage">
            <b>Bạn đang gọi món tại {activeDineInOrder.table?.name || `Bàn ${tableCode}`}</b>
            <span>Không thể đặt thêm bàn trong khi phiên tại quán chưa hoàn tất.</span>
            <small>Hãy thanh toán hoặc nhờ nhân viên kết thúc phiên hiện tại trước.</small>
          </div>
        )}

        {showTablePicker && <div className="table-choice">
          <div>
            <span>SƠ ĐỒ BÀN</span>
            <h2>{changingTable ? 'Chọn vị trí mới' : 'Chọn thời gian và tầng bạn thích'}</h2>
            <p>{changingTable ? 'Bàn có khách hoặc không phù hợp được làm mờ. Chỉ bàn trống trong khung giờ của bạn mới chọn được.' : 'Chỉ những bàn còn trống suốt khung giờ bạn chọn mới có thể đặt.'}</p>
          </div>

          {!changingTable && <div className="reservation-schedule">
          <div className="reservation-row">
            <label>
              <span>Ngày đặt</span>
              <input type="date" min={today} value={form.date} onChange={change('date')} />
            </label>
            <label>
              <span>Giờ bắt đầu</span>
              <select value={form.time} onChange={change('time')}>
                {TIME_OPTIONS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="reservation-row">
            <label>
              <span>Thời lượng</span>
              <select value={form.durationHours} onChange={change('durationHours')}>
                {DURATIONS.map((h) => (
                  <option key={h} value={h}>
                    {h} giờ
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Số khách</span>
              <select value={form.guests} onChange={change('guests')}>
                {GUEST_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} khách
                  </option>
                ))}
              </select>
            </label>
          </div>
          </div>
          }
          <p className="reservation-time-preview">
            Thời gian sử dụng: <b>{form.time} – {previewEnd}</b>
          </p>
          <p className="reservation-picker-hint">
            Bấm chọn 1 bàn bên dưới, sau đó điền thông tin và bấm “Gửi yêu cầu đặt bàn” ở cuối form —
            bàn chỉ thực sự được giữ sau bước gửi yêu cầu đó.
          </p>

          <div className="floor-tabs">
            {floors.map((item) => (
              <button
                type="button"
                className={floor === item ? 'selected' : ''}
                onClick={() => {
                  setFloor(item);
                  setSelected(null);
                }}
                key={item}
              >
                <b>{floorCopy[item]?.[0]}</b>
                <small>{tables.filter((table) => (table.floor || 1) === item && candidateIds.has(table.id)).length} bàn trống</small>
              </button>
            ))}
          </div>

          <div className="available-tables">
            {shown.map((table) => {
              const currentReservationTable = table.id === activeReservation?.tableId;
              const currentOrderTable = !activeReservation && mapTableCode(table) === tableCode?.toUpperCase();
              const currentTable = currentReservationTable || currentOrderTable;
              const visuallyAvailable = !currentTable && candidateIds.has(table.id);
              const selectable = (!activeReservation || changingTable) && visuallyAvailable;
              return (
                <button
                  type="button"
                  disabled={!selectable}
                  className={`${selectedTableId === table.id && !currentTable ? 'selected ' : ''}${currentTable ? 'unavailable current-position' : !visuallyAvailable ? 'unavailable' : ''}`}
                  onClick={() => select(table)}
                  key={table.id}
                >
                  <b>{table.name}</b>
                  <span>{table.capacity} chỗ</span>
                  <small>{currentTable ? 'Vị trí hiện tại' : selected?.id === table.id ? 'Đang chọn — chưa gửi' : visuallyAvailable ? 'Còn trống khung giờ này' : 'Đã có khách / không phù hợp'}</small>
                </button>
              );
            })}
          </div>
        </div>}

        {selected && (!activeReservation || editing) && (
          <form className={`reservation-form ${submitting ? 'is-submitting' : ''}`} onSubmit={submit} ref={editFormRef} aria-busy={submitting}>
            <div>
              <span>
                {activeReservation ? (changingTable ? 'ĐỔI SANG' : 'SỬA') : 'GIỮ'} {selected.name?.toUpperCase()}
              </span>
              <h2>{activeReservation ? (changingTable ? 'Xác nhận đổi vị trí' : 'Cập nhật đặt bàn') : 'Hẹn gặp bạn nhé'}</h2>
              <p>
                {changingTable
                  ? `Giữ nguyên lịch hẹn ${form.time} – ${previewEnd}; chỉ thay đổi vị trí bàn.`
                  : `Thời gian sử dụng: ${form.time} – ${previewEnd}. Nếu quá 15 phút chưa đến, thu ngân sẽ liên hệ và xác nhận hủy chỗ.`}
              </p>
            </div>
            {!changingTable && <>
              <label>
                Họ và tên
                <span className="clearable-wrap"><input required value={form.name} onChange={change('name')} />{form.name && (
  <button type="button" className="input-clear-btn" onClick={() => change('name')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
              </label>
              <label>
                Số điện thoại
                <span className="clearable-wrap"><input required value={form.phone} onChange={change('phone')} />{form.phone && (
  <button type="button" className="input-clear-btn" onClick={() => change('phone')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
              </label>
            </>}
            {activeReservation && !changingTable && (
              <>
                <div className="reservation-row reservation-edit-schedule">
                  <label>
                    Ngày
                    <input type="date" min={today} value={form.date} onChange={change('date')} />
                  </label>
                  <label>
                    Giờ bắt đầu
                    <select value={form.time} onChange={change('time')}>
                      {TIME_OPTIONS.map((time) => <option key={time}>{time}</option>)}
                    </select>
                  </label>
                </div>
                <div className="reservation-row reservation-edit-schedule">
                  <label>
                    Thời lượng
                    <select value={form.durationHours} onChange={change('durationHours')}>
                      {DURATIONS.map((hours) => <option key={hours} value={hours}>{hours} giờ</option>)}
                    </select>
                  </label>
                  <label>
                    Số khách
                    <select value={form.guests} onChange={change('guests')}>
                      {GUEST_OPTIONS.map((guests) => <option key={guests} value={guests}>{guests} khách</option>)}
                    </select>
                  </label>
                </div>
                <p className="reservation-time-preview">Thời gian sử dụng mới: <b>{form.time} – {previewEnd}</b></p>
              </>
            )}
            {!changingTable && <label>
              Nhắn quán
              <span className="clearable-wrap clearable-wrap-top"><textarea rows="3" value={form.note} onChange={change('note')} />{form.note && (
  <button type="button" className="input-clear-btn" onClick={() => change('note')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </label>}
            <button className="primary" disabled={submitting} aria-busy={submitting}>
              {submitting
                ? (activeReservation ? 'Đang lưu thay đổi…' : 'Đang gửi yêu cầu…')
                : (activeReservation ? (changingTable ? 'Xác nhận đổi bàn' : 'Lưu thay đổi') : 'Gửi yêu cầu đặt bàn')}
            </button>
            {activeReservation && (
              <button type="button" className="reservation-cancel-edit" onClick={() => { setEditing(false); setChangingTable(false); setSelected(null); }}>
                Quay lại lịch hẹn
              </button>
            )}
            {submitting && <div className="reservation-submit-loading" role="status">{activeReservation ? 'Đang lưu thay đổi…' : 'Đang gửi yêu cầu đặt bàn…'}</div>}
          </form>
        )}
      </section>

      {reminderOpen && reservation && (
        <div className="modal-backdrop" onClick={() => closeReminder(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Sắp hết giờ sử dụng bàn</h2>
            <p>Thời gian sử dụng bàn của bạn sẽ kết thúc lúc {formatHHmm(reservation.endTime)}. Bạn có muốn gia hạn thêm 1 giờ không?</p>
            <div className="reservation-modal-actions">
              <button className="primary" disabled={busy} onClick={requestExtend}>
                Gia hạn thêm 1 giờ
              </button>
              <button disabled={busy} onClick={declineExtend}>
                Không gia hạn
              </button>
            </div>
          </div>
        </div>
      )}

      {switchPrompt && (
        <div className="modal-backdrop" onClick={declineSwitch}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Chuyển sang bàn khác?</h2>
            <p>{switchPrompt.message}</p>
            {switchPrompt.suggestedTable && (
              <p>
                <b>
                  Bàn gợi ý: {switchPrompt.suggestedTable.name} ({switchPrompt.suggestedTable.capacity} chỗ)
                </b>
              </p>
            )}
            <div className="reservation-modal-actions">
              <button className="primary" disabled={busy} onClick={confirmSwitch}>
                Chuyển sang bàn khác
              </button>
              <button disabled={busy} onClick={declineSwitch}>
                Kết thúc sử dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
