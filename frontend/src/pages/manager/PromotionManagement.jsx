import { useEffect, useState } from 'react';
import { Gift, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const emptyForm = { code: '', description: '', type: 'PERCENT', value: '', minOrderTotal: '', active: true };

export default function PromotionManagement() {
  const [promotions, setPromotions] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const { push } = useToast();
  const confirm = useConfirm();

  const load = () => {
    api.get('/promotions').then(setPromotions).catch(() => setPromotions([]));
  };

  useEffect(load, []);
  // MỚI: tự làm mới khi khuyến mãi bị đổi từ nơi khác — xem CatalogEventsProducer.
  useRealtime('/topic/catalog', load);

  const create = async () => {
    if (!form.code.trim() || form.value === '') {
      push('Nhập mã khuyến mãi và giá trị giảm trước khi tạo.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/promotions', {
        code: form.code.trim().toUpperCase(),
        description: form.description,
        type: form.type,
        value: Number(form.value),
        minOrderTotal: Number(form.minOrderTotal),
        active: true,
      });
      setForm(emptyForm);
      push('Đã tạo khuyến mãi', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể tạo khuyến mãi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (p) => {
    setSubmitting(true);
    try {
      await api.patch(`/promotions/${p.id}`, { ...p, active: !p.active });
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật khuyến mãi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id) => {
    if (!(await confirm({ message: 'Xoá mã khuyến mãi này? Thao tác này không thể hoàn tác.', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/promotions/${id}`);
      load();
    } catch (err) {
      push(err.message || 'Không thể xoá khuyến mãi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (promotions === null) return <StaffShell navItems={MANAGER_NAV}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Khuyến mãi</h1>
          <p>Tạo mã giảm giá cho khách áp dụng lúc đặt món.</p>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <h2>
          <Plus size={18} /> Tạo mã mới
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <span className="clearable-wrap"><input placeholder="Mã (VD: SUMMER10)" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />{form.code && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, code: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            <option value="PERCENT">Giảm theo %</option>
            <option value="AMOUNT">Giảm số tiền cố định</option>
          </select>
          <input type="number" min="0" placeholder={form.type === 'PERCENT' ? 'Ví dụ: 10 (%)' : 'Ví dụ: 20000 (đ)'} value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} />
          <input type="number" min="0" placeholder="Đơn tối thiểu (đ, để trống = không yêu cầu)" value={form.minOrderTotal} onChange={(e) => setForm((f) => ({ ...f, minOrderTotal: e.target.value }))} />
        </div>
        <span className="clearable-wrap"><input
          placeholder="Mô tả hiển thị cho khách"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          style={{ width: '100%', marginTop: 10 }}
        />{form.description && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, description: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
        <button className="btn dark" style={{ marginTop: 10 }} onClick={create} disabled={submitting}>
          {submitting ? <LoaderCircle className="spin" size={14} /> : 'Tạo khuyến mãi'}
        </button>
      </div>

      <div className="work-heading">
        <Gift size={18} /> Danh sách khuyến mãi
      </div>
      {promotions.length === 0 ? (
        <p className="empty">Chưa có khuyến mãi nào.</p>
      ) : (
        <div className="panel">
          {promotions.map((p) => (
            <div className="row" key={p.id}>
              <div className="grow">
                <b>{p.code}</b>
                <small>{p.description}</small>
                <small>
                  {p.type === 'PERCENT' ? `Giảm ${p.value}%` : `Giảm ${formatVnd(p.value)}`} · Đơn tối thiểu {formatVnd(p.minOrderTotal)} · Đã dùng {p.usedCount} lần
                </small>
              </div>
              <button className={`btn ${p.active ? '' : 'danger'}`} onClick={() => toggleActive(p)} disabled={submitting}>
                {p.active ? 'Đang áp dụng' : 'Đã tắt'}
              </button>
              <button className="round danger" onClick={() => remove(p.id)} disabled={submitting}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
