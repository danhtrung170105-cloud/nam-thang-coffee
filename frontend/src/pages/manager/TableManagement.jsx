import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { LayoutGrid, LoaderCircle, Printer, Trash2, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { TABLE_STATUS_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';
import { useQrAddress } from '../../lib/useQrAddress';

export default function TableManagement() {
  const [tables, setTables] = useState(null);
  const [form, setForm] = useState({ code: '', name: '', capacity: '' });
  const [qrByCode, setQrByCode] = useState({});
  const [generatedQrBaseUrl, setGeneratedQrBaseUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { push } = useToast();
  const confirm = useConfirm();
  const qrBaseUrl = useQrAddress();
  const load = () => {
    api.get('/tables').then(setTables).catch(() => setTables([]));
  };

  useEffect(load, []);
  // MỚI: trang "Sơ đồ bàn" (Nhân viên) đã có realtime cho bàn/đơn; trang này (Quản lý) thì
  // chưa, nên trạng thái bàn có thể lệch giữa 2 vai trò — thêm để luôn khớp nhau.
  useRealtime('/topic/tables', load);
  useRealtime('/topic/orders', load);

  useEffect(() => {
    if (!tables || !qrBaseUrl) return;
    let cancelled = false;
    setQrByCode({});
    Promise.all(tables.map(async (t) => {
      const url = `${qrBaseUrl}/ban/${encodeURIComponent(t.qrToken || t.code)}`;
      return [t.code, await QRCode.toDataURL(url, { margin: 4, width: 320 })];
    })).then((entries) => {
      if (!cancelled) {
        setQrByCode(Object.fromEntries(entries));
        setGeneratedQrBaseUrl(qrBaseUrl);
      }
    }).catch(() => {
      if (!cancelled) push('Không thể tạo mã QR. Vui lòng tải lại trang.', 'error');
    });
    return () => { cancelled = true; };
  }, [tables, qrBaseUrl, push]);

  const addTable = async () => {
    if (!form.code.trim()) return;
    if (form.capacity !== '' && Number(form.capacity) < 1) {
      push('Sức chứa của bàn phải từ 1 người trở lên.', 'error');
      return;
    }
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
        </div>
      </div>
      <div className="panel" style={{ marginTop: 20 }}>
        <h2>
          Thêm bàn mới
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
          <label>Sức chứa (người)<input type="number" min="1" placeholder="Ví dụ: 4" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value === '' ? '' : Math.max(1, Number(e.target.value) || 1) }))} /></label>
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
                {generatedQrBaseUrl === qrBaseUrl && qrByCode[t.code] ? <img src={qrByCode[t.code]} alt={`QR ${t.code}`} width={160} height={160} /> : <Loading label={qrBaseUrl ? 'Đang tạo QR…' : 'Đang nhận địa chỉ mạng…'} />}
              </div>
              <div className="table-card-actions">
                {generatedQrBaseUrl === qrBaseUrl && qrByCode[t.code] && <a className="btn" href={qrByCode[t.code]} download={`qr-${t.code}-${new URL(qrBaseUrl).hostname}.png`}>
                  <Printer size={13} /> Tải QR
                </a>}
                {qrBaseUrl && <a className="btn" href={`${qrBaseUrl}/ban/${encodeURIComponent(t.qrToken || t.code)}`} target="_blank" rel="noreferrer">Mở bàn</a>}
                <button className="round danger" aria-label={`Xóa ${t.name}`} onClick={() => deleteTable(t.id)} disabled={submitting}>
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
