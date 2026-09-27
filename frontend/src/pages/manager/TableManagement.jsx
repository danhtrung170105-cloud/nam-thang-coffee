import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { LayoutGrid, LoaderCircle, Plus, Printer, Trash2 } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { TABLE_STATUS_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';

export default function TableManagement() {
  const [tables, setTables] = useState(null);
  const [form, setForm] = useState({ code: '', name: '', capacity: '' });
  const [qrByCode, setQrByCode] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const { push } = useToast();
  const confirm = useConfirm();

  const load = () => {
    api.get('/tables').then(setTables).catch(() => setTables([]));
  };

  useEffect(load, []);
  // MỚI: trang "Sơ đồ bàn" (Nhân viên) đã có realtime cho bàn/đơn; trang này (Quản lý) thì
  // chưa, nên trạng thái bàn có thể lệch giữa 2 vai trò — thêm để luôn khớp nhau.
  useRealtime('/topic/tables', load);
  useRealtime('/topic/orders', load);

  useEffect(() => {
    if (!tables) return;
    tables.forEach((t) => {
      if (qrByCode[t.code]) return;
      const url = `${window.location.origin}/ban/${t.code}`;
      QRCode.toDataURL(url, { margin: 1, width: 140 }).then((dataUrl) => {
        setQrByCode((prev) => ({ ...prev, [t.code]: dataUrl }));
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables]);

  const addTable = async () => {
    if (!form.code.trim()) return;
    setSubmitting(true);
    try {
      await api.post('/tables', { code: form.code.trim().toUpperCase(), name: form.name || `Bàn ${form.code}`, capacity: Number(form.capacity) || 4 });
      setForm({ code: '', name: '', capacity: '' });
      load();
    } catch (err) {
      push(err.message || 'Không thể thêm bàn', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteTable = async (id) => {
    if (!(await confirm({ message: 'Xoá bàn này? Mã QR của bàn cũng sẽ không còn sử dụng được.', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/tables/${id}`);
      load();
    } catch (err) {
      push('Không thể xoá bàn đang có đơn', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Quản lý bàn</h1>
          <p>Mỗi bàn có mã QR riêng để khách quét gọi món.</p>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <h2>
          <Plus size={18} /> Thêm bàn mới
        </h2>
        <div className="table-create-form">
          <label>Mã bàn<span className="clearable-wrap"><input placeholder="Ví dụ: T09" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />{form.code && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, code: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label>
          <label>Tên hiển thị<span className="clearable-wrap"><input placeholder="Ví dụ: Bàn gần cửa sổ" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />{form.name && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label>
          <label>Sức chứa (người)<input type="number" min="1" placeholder="Ví dụ: 4" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))} /></label>
          <button className="btn dark" onClick={addTable} disabled={submitting}>
            {submitting ? <LoaderCircle className="spin" size={14} /> : 'Thêm bàn'}
          </button>
        </div>
      </div>

      <div className="work-heading">
        <LayoutGrid size={18} /> Danh sách bàn
      </div>
      {tables === null ? (
        <Loading />
      ) : (
        <div className="table-grid">
          {tables.map((t) => (
            <div className="dine-table center" key={t.id}>
              <span className={`table-status ${t.status}`}>{TABLE_STATUS_LABEL[t.status]}</span>
              <h3>{t.name}</h3>
              <p className="muted" style={{ fontSize: 12 }}>
                {t.code} · {t.capacity} người
              </p>
              <div className="qr-box">
                {qrByCode[t.code] ? <img src={qrByCode[t.code]} alt={`QR ${t.code}`} width={120} height={120} /> : <Loading label="" />}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 10, justifyContent: 'center' }}>
                <a className="btn" href={qrByCode[t.code]} download={`qr-${t.code}.png`}>
                  <Printer size={13} /> Tải QR
                </a>
                <button className="round danger" onClick={() => deleteTable(t.id)} disabled={submitting}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
