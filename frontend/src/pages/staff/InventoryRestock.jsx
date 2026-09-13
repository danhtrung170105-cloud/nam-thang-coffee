import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Home, Package, PackagePlus, Search } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

// Trang đích sau khi đăng nhập/điều hướng của từng vai trò — dùng để hiện link "quay lại" phù hợp,
// vì trang nhập kho này dùng chung cho mọi vai trò (STAFF/BARISTA/CASHIER/MANAGER/OWNER).
const ROLE_HOME = {
  STAFF: { to: '/thu-ngan/ban', label: 'Phục vụ & bàn' },
  BARISTA: { to: '/pha-che', label: 'Hàng chờ pha chế' },
  CASHIER: { to: '/thu-ngan', label: 'Thanh toán' },
  MANAGER: { to: '/quan-ly', label: 'Tổng quan quán' },
  OWNER: { to: '/quan-ly', label: 'Tổng quan quán' },
};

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
  const [draft, setDraft] = useState({});
  const [query, setQuery] = useState('');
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

  const home = ROLE_HOME[user?.role];
  const navItems = [
    ...(home ? [{ to: home.to, label: home.label, icon: Home, end: true }] : []),
    { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
  ];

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

  const setAmount = (id, value) => setDraft((d) => ({ ...d, [id]: { ...d[id], amount: value } }));
  const setNote = (id, value) => setDraft((d) => ({ ...d, [id]: { ...d[id], note: value } }));

  const submit = async (ingredient) => {
    const entry = draft[ingredient.id] || {};
    const amount = Number(entry.amount);
    if (!amount || amount <= 0) {
      push('Nhập số lượng lớn hơn 0', 'error');
      return;
    }
    try {
      await api.patch(`/inventory/ingredients/${ingredient.id}/stock`, { amount, note: entry.note || null });
      push(`Đã nhập thêm ${amount} ${ingredient.unit} ${ingredient.name}`, 'success');
      setDraft((d) => ({ ...d, [ingredient.id]: { amount: '', note: '' } }));
      load();
    } catch (err) {
      push(err.message || 'Không thể nhập kho', 'error');
    }
  };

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

      {ingredients.length > 0 && (
        <div className="list-search" style={{ marginTop: 18 }}>
          <Search size={15} />
          <input placeholder="Tìm nguyên liệu..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {loadError ? (
        <div className="form-error" style={{ marginTop: 18 }}>
          Không thể kết nối kho: {loadError} Kiểm tra dịch vụ kho và cấu hình VITE_INVENTORY_API_URL.
        </div>
      ) : ingredients.length === 0 ? (
        <p className="empty">Chưa có nguyên liệu nào trong hệ thống. Liên hệ quản lý để thêm mới.</p>
      ) : filtered.length === 0 ? (
        <p className="empty">Không tìm thấy nguyên liệu phù hợp.</p>
      ) : (
        <div className="admin-grid" style={{ marginTop: 16 }}>
          {filtered.map((i) => {
            const entry = draft[i.id] || {};
            const low = Number(i.stock) <= Number(i.reorderLevel);
            return (
              <div className={`panel${low ? ' panel-low-stock' : ''}`} key={i.id}>
                <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {i.name}
                  {low && <AlertTriangle size={14} color="var(--warn)" />}
                </h2>
                <p className="muted" style={{ fontSize: 12 }}>
                  Tồn hiện tại: {i.stock} {i.unit}
                </p>
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <input
                    type="number"
                    placeholder={`Số lượng nhập (${i.unit})`}
                    value={entry.amount || ''}
                    onChange={(e) => setAmount(i.id, e.target.value)}
                    style={{ width: 150 }}
                  />
                  <input
                    placeholder="Ghi chú (tuỳ chọn, VD: nhà cung cấp)"
                    value={entry.note || ''}
                    onChange={(e) => setNote(i.id, e.target.value)}
                    style={{ flex: 1, minWidth: 160 }}
                  />
                  <button className="btn dark" onClick={() => submit(i)}>
                    <PackagePlus size={14} /> Nhập kho
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </StaffShell>
  );
}
