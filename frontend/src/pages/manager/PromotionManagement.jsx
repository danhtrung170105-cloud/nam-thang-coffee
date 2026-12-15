import { useEffect, useState } from 'react';
import { BadgePercent, Gift, LoaderCircle, Trash2, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const emptyForm = { code: '', description: '', type: 'PERCENT', value: '', minOrderTotal: '', active: true };
const nonNegativeValue = (value) => (value === '' ? '' : Math.max(0, Number(value) || 0));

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
    if (Number(form.value) < 0 || Number(form.minOrderTotal || 0) < 0) {
      push('Giá trị khuyến mãi không thể là số âm.', 'error');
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
        </div>
      </div>

      <section className="promotion-create">
        <div className="promotion-create-head">
          <span><BadgePercent size={19} /></span>
          <h2>Tạo ưu đãi</h2>
        </div>
        <div className="promotion-form-grid">
          <label>Mã ưu đãi<span className="clearable-wrap"><input placeholder="VD: SUMMER10" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />{form.code && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, code: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label>
          <label>Hình thức<select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            <option value="PERCENT">Giảm theo %</option>
            <option value="AMOUNT">Giảm số tiền cố định</option>
          </select></label>
          <label>Giá trị<input type="number" min="0" placeholder={form.type === 'PERCENT' ? 'VD: 10' : 'VD: 20.000'} value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: nonNegativeValue(e.target.value) }))} /></label>
          <label>Đơn tối thiểu<input type="number" min="0" placeholder="Không yêu cầu" value={form.minOrderTotal} onChange={(e) => setForm((f) => ({ ...f, minOrderTotal: nonNegativeValue(e.target.value) }))} /></label>
        </div>
        <label className="promotion-description">Nội dung ưu đãi<span className="clearable-wrap"><input
          placeholder="VD: Giảm 10% cho hóa đơn từ 50.000đ"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />{form.description && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, description: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label>
        <div className="promotion-create-actions"><button className="btn dark" onClick={create} disabled={submitting}>
          {submitting ? <LoaderCircle className="spin" size={14} /> : 'Lưu ưu đãi'}
        </button></div>
      </section>

      <div className="promotion-section-head">
        <div><h2>Danh sách khuyến mãi</h2></div>
        <b>{promotions.length}</b>
      </div>
      {promotions.length === 0 ? (
        <div className="promotion-empty"><Gift size={22} /><span>Chưa có ưu đãi nào</span></div>
      ) : (
        <div className="promotion-list">
          {promotions.map((p) => (
            <article className="promotion-item" key={p.id}>
              <div className="promotion-code-icon"><Gift size={18} /></div>
              <div className="promotion-item-main">
                <b>{p.code}</b>
                <p>{p.description || 'Ưu đãi dành cho khách hàng Năm Tháng.'}</p>
                <div className="promotion-meta">
                  <span>{p.type === 'PERCENT' ? `Giảm ${p.value}%` : `Giảm ${formatVnd(p.value)}`}</span>
                  <span>{Number(p.minOrderTotal) > 0 ? `Đơn từ ${formatVnd(p.minOrderTotal)}` : 'Không yêu cầu đơn tối thiểu'}</span>
                  <span>Đã dùng {p.usedCount} lần</span>
                </div>
              </div>
              <div className="promotion-item-actions">
                <button className={`promotion-state ${p.active ? 'is-active' : ''}`} onClick={() => toggleActive(p)} disabled={submitting}>
                  {p.active ? 'Đang áp dụng' : 'Tạm dừng'}
                </button>
                <button className="round danger" onClick={() => remove(p.id)} disabled={submitting} aria-label={`Xóa ${p.code}`}>
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
