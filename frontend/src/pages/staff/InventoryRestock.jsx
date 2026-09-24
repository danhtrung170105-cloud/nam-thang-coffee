import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, LoaderCircle, Package, PackagePlus, Search, X } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { staffNavForRole } from './nav';

/**
 * Cho phép nhân viên (không chỉ quản lý) ghi nhận nguyên liệu mới về kho ngay khi nhận hàng —
 * chỉ cộng thêm số lượng, không sửa/xoá được định nghĩa nguyên liệu hay công thức. Mỗi lần nhập
 * đều lưu lại người nhập để quản lý/chủ quán đối chiếu sau (xem mục "Lịch sử nhập kho" ở trang
 * Quản lý kho).
 */
export default function InventoryRestock() {
  const { user } = useAuth();
  const [ingredients, setIngredients] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({ amount: '', note: '' });
  const [submitting, setSubmitting] = useState(false);
  const { push } = useToast();

  const load = () => {
    api.get('/inventory/ingredients')
      .then((data) => {
        setIngredients(data);
        setLoadError('');
      })
      .catch((error) => {
        setIngredients([]);
        setLoadError(error.message || 'Không thể tải dữ liệu kho.');
      });
  };

  useEffect(load, []);
  // MỚI: tự làm mới khi Quản lý sửa tồn kho/nguyên liệu — xem InventoryEventsProducer.
  useRealtime('/topic/inventory', load);

  const navItems = staffNavForRole(user?.role);

  const filtered = useMemo(() => {
    const list = ingredients || [];
    const sorted = [...list].sort((a, b) => {
      const aLow = Number(a.stock) <= Number(a.reorderLevel);
      const bLow = Number(b.stock) <= Number(b.reorderLevel);
      if (aLow !== bLow) return aLow ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
    const term = query.trim().toLowerCase();
    if (!term) return sorted;
    return sorted.filter((i) => i.name.toLowerCase().includes(term));
  }, [ingredients, query]);

  const openRestock = (ingredient) => {
    setRestockTarget(ingredient);
    setRestockForm({ amount: '', note: '' });
  };

  const submit = async () => {
    if (!restockTarget) return;
    const amount = Number(restockForm.amount);
    if (!amount || amount <= 0) {
      push('Nhập số lượng lớn hơn 0', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`/inventory/ingredients/${restockTarget.id}/stock`, { amount, note: restockForm.note.trim() || null });
      push(`Đã nhập thêm ${amount} ${restockTarget.unit} ${restockTarget.name}`, 'success');
      setRestockTarget(null);
      load();
    } catch (err) {
      push(err.message || 'Không thể nhập kho', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Quản lý/chủ quán dùng đúng trang quản trị kho đầy đủ; nhân viên chỉ thấy luồng nhập kho.
  if (user?.role === 'MANAGER' || user?.role === 'OWNER') return <Navigate to="/quan-ly/kho" replace />;

  if (ingredients === null) {
    return (
      <StaffShell navItems={navItems}>
        <Loading />
      </StaffShell>
    );
  }

  return (
    <StaffShell navItems={navItems}>
      <div className="work-top">
        <div>
          <h1>Nhập kho</h1>
          <p>Ghi nhận nguyên liệu mới về — chỉ cộng thêm số lượng tồn kho, không sửa được định nghĩa nguyên liệu.</p>
        </div>
      </div>

      {loadError ? (
        <div className="form-error" style={{ marginTop: 18 }}>
          Không thể kết nối kho: {loadError} Kiểm tra dịch vụ kho và cấu hình VITE_INVENTORY_API_URL.
        </div>
      ) : ingredients.length === 0 ? (
        <p className="empty">Chưa có nguyên liệu nào trong hệ thống. Liên hệ quản lý để thêm mới.</p>
      ) : filtered.length === 0 ? (
        <p className="empty">Không tìm thấy nguyên liệu phù hợp.</p>
      ) : (
        <div className="panel inventory-restock-panel" style={{ marginTop: 20 }}>
          <div className="inventory-panel-title">
            <div><h2><Package size={18} /> Tồn kho nguyên liệu</h2><p>Danh sách chỉ để theo dõi. Chọn “Nhập kho” để ghi nhận nguyên liệu mới về.</p></div>
          </div>
          <div className="list-search" style={{ marginBottom: 14 }}>
            <Search size={15} />
            <input placeholder="Tìm nguyên liệu..." value={query} onChange={(e) => setQuery(e.target.value)} />{query && (
  <button type="button" className="input-clear-btn" onClick={() => setQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
    <X size={13} />
  </button>
)}
          </div>
          <div className="inventory-table" role="table">
            <div className="inventory-table-head" role="row"><span>Nguyên liệu</span><span>Tồn kho</span><span>Ngưỡng</span><span>Trạng thái</span><span>Thao tác</span></div>
            {filtered.map((i) => {
              const low = Number(i.stock) <= Number(i.reorderLevel);
              return <div className="inventory-table-row" role="row" key={i.id}>
                <span className="inventory-name"><b>{i.name}</b><small>Đơn vị tính: {i.unit}</small></span>
                <b>{i.stock} <small>{i.unit}</small></b>
                <span>{i.reorderLevel} <small>{i.unit}</small></span>
                <span className={low ? 'inventory-status low' : 'inventory-status'}>{low ? <><AlertTriangle size={13} /> Sắp hết</> : 'Ổn định'}</span>
                <span className="inventory-actions"><button className="btn soft" onClick={() => openRestock(i)} disabled={submitting}><PackagePlus size={14} /> Nhập kho</button></span>
              </div>;
            })}
          </div>
        </div>
      )}
      {restockTarget && <div className="inventory-dialog-backdrop" role="presentation"><section className="inventory-dialog inventory-dialog-small" role="dialog" aria-modal="true" aria-labelledby="staff-restock-title"><div className="inventory-dialog-header"><div><span>NHẬP KHO</span><h2 id="staff-restock-title">{restockTarget.name}</h2><p>Tồn hiện tại: <b>{restockTarget.stock} {restockTarget.unit}</b></p></div><button className="round" title="Đóng" onClick={() => setRestockTarget(null)}><X size={16} /></button></div><div className="inventory-dialog-form"><label>Số lượng nhập thêm ({restockTarget.unit})<input autoFocus type="number" min="0" placeholder="Ví dụ: 5" value={restockForm.amount} onChange={(e) => setRestockForm((form) => ({ ...form, amount: e.target.value }))} /></label><label>Ghi chú nhập kho <span className="clearable-wrap"><input placeholder="Ví dụ: Nhà cung cấp A, phiếu nhập #001" value={restockForm.note} onChange={(e) => setRestockForm((form) => ({ ...form, note: e.target.value }))} />{restockForm.note && (
  <button type="button" className="input-clear-btn" onClick={() => setRestockForm((f) => ({ ...f, note: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><button className="btn dark" onClick={submit} disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={14} /> : <PackagePlus size={14} />} {submitting ? 'Đang xử lý…' : 'Xác nhận nhập kho'}</button></div></section></div>}
    </StaffShell>
  );
}
