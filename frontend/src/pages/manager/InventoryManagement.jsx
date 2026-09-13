import { useEffect, useState } from 'react';
import { AlertTriangle, History, Package, PackagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, ROLE_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';

export default function InventoryManagement() {
  const [ingredients, setIngredients] = useState(null);
  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState({});
  const [movements, setMovements] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({ amount: '', note: '' });
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', unit: '', stock: '', reorderLevel: '' });
  const [form, setForm] = useState({ name: '', unit: '', stock: '', reorderLevel: '' });
  const [recipeForm, setRecipeForm] = useState({ productId: '', ingredientId: '', qtyPerUnit: '' });
  const { push } = useToast();

  const load = () => {
    api.get('/inventory/ingredients').then((data) => {
      setIngredients(data);
      setLoadError('');
    }).catch((error) => {
      setIngredients([]);
      setLoadError(error.message || 'Không thể kết nối tới dịch vụ kho.');
    });
    api.get('/products').then(setProducts).catch(() => setProducts([]));
    // Đối chiếu nhân viên đã nhập kho gì — vì giờ STAFF/BARISTA/CASHIER cũng được nhập, không chỉ MANAGER/OWNER.
    api.get('/inventory/stock-movements').then(setMovements).catch(() => setMovements([]));
  };

  useEffect(load, []);
  // MỚI: tự làm mới khi nguyên liệu/công thức bị đổi từ nơi khác (kể cả khi Nhân viên vừa
  // nhập kho ở trang "Nhập kho") — xem InventoryEventsProducer (inventory-service).
  useRealtime('/topic/inventory', load);

  const loadRecipe = async (productId) => {
    const list = await api.get(`/inventory/recipes/${productId}`);
    setRecipes((prev) => ({ ...prev, [productId]: list }));
  };

  useEffect(() => {
    if (recipeForm.productId) loadRecipe(recipeForm.productId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipeForm.productId]);

  const addIngredient = async () => {
    if (!form.name.trim()) {
      setFormError('Nhập tên nguyên liệu trước khi thêm.');
      return;
    }
    try {
      setFormError('');
      await api.post('/inventory/ingredients', { name: form.name.trim(), unit: form.unit.trim() || 'đơn vị', stock: Number(form.stock), reorderLevel: Number(form.reorderLevel) });
      setForm({ name: '', unit: '', stock: '', reorderLevel: '' });
      push('Đã thêm nguyên liệu vào kho.', 'success');
      load();
    } catch (error) {
      const message = error.message || 'Không thể thêm nguyên liệu.';
      setFormError(message);
      push(message, 'error');
    }
  };

  const openRestock = (ingredient) => {
    setEditTarget(null);
    setRestockTarget(ingredient);
    setRestockForm({ amount: '', note: '' });
  };

  const submitRestock = async () => {
    const amount = Number(restockForm.amount);
    if (!amount || amount <= 0) {
      push('Số lượng nhập phải lớn hơn 0.', 'error');
      return;
    }
    try {
      await api.patch(`/inventory/ingredients/${restockTarget.id}/stock`, { amount, note: restockForm.note.trim() || null });
      push(`Đã nhập thêm ${amount} ${restockTarget.unit} ${restockTarget.name}.`, 'success');
      setRestockTarget(null);
      load();
    } catch (error) {
      push(error.message || 'Không thể nhập kho.', 'error');
    }
  };

  const openEdit = (ingredient) => {
    setRestockTarget(null);
    setEditTarget(ingredient);
    setEditForm({ name: ingredient.name || '', unit: ingredient.unit || '', stock: ingredient.stock ?? '', reorderLevel: ingredient.reorderLevel ?? '' });
  };

  const submitEdit = async () => {
    if (!editForm.name.trim() || !editForm.unit.trim()) {
      push('Cần nhập tên và đơn vị của nguyên liệu.', 'error');
      return;
    }
    try {
      await api.patch(`/inventory/ingredients/${editTarget.id}`, {
        ...editTarget,
        name: editForm.name.trim(),
        unit: editForm.unit.trim(),
        stock: Number(editForm.stock),
        reorderLevel: Number(editForm.reorderLevel),
      });
      push(`Đã cập nhật ${editForm.name.trim()}.`, 'success');
      setEditTarget(null);
      load();
    } catch (error) {
      push(error.message || 'Không thể cập nhật nguyên liệu.', 'error');
    }
  };

  const deleteIngredient = async (id) => {
    try {
      await api.del(`/inventory/ingredients/${id}`);
      load();
    } catch (err) {
      push('Không thể xoá — có công thức đang dùng nguyên liệu này', 'error');
    }
  };

  const addRecipe = async () => {
    if (!recipeForm.productId || !recipeForm.ingredientId || !recipeForm.qtyPerUnit) return;
    await api.post('/inventory/recipes', {
      productId: Number(recipeForm.productId),
      ingredientId: Number(recipeForm.ingredientId),
      qtyPerUnit: Number(recipeForm.qtyPerUnit),
    });
    loadRecipe(recipeForm.productId);
  };

  const deleteRecipe = async (id) => {
    await api.del(`/inventory/recipes/${id}`);
    loadRecipe(recipeForm.productId);
  };

  if (ingredients === null) return <StaffShell navItems={MANAGER_NAV}><Loading /></StaffShell>;

  const filteredIngredients = (() => {
    const term = query.trim().toLowerCase();
    if (!term) return ingredients;
    return ingredients.filter((i) => i.name.toLowerCase().includes(term));
  })();

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Kho nguyên liệu</h1>
          <p>Theo dõi tồn kho và công thức pha chế (BOM) để tự động trừ kho khi có đơn.</p>
        </div>
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="inventory-panel-title">
            <div><h2><Package size={18} /> Nguyên liệu</h2><p>Danh sách chỉ để theo dõi tồn kho. Chọn thao tác ở từng dòng để nhập hoặc chỉnh sửa.</p></div>
            <button className="btn dark" onClick={() => { setShowCreate((open) => !open); setRestockTarget(null); setEditTarget(null); }}><Plus size={14} /> Thêm nguyên liệu</button>
          </div>
          {loadError && <div className="form-error">Không thể tải kho: {loadError} Kiểm tra VITE_INVENTORY_API_URL và Inventory Service.</div>}
          {ingredients.length > 3 && (
            <div className="list-search" style={{ marginBottom: 10 }}>
              <Search size={15} />
              <input placeholder="Tìm nguyên liệu..." value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
          {filteredIngredients.length === 0 && <p className="empty">{loadError ? 'Dịch vụ kho chưa phản hồi nên chưa thể hiển thị nguyên liệu.' : 'Chưa có nguyên liệu nào. Thêm nguyên liệu đầu tiên ở biểu mẫu bên dưới.'}</p>}
          {filteredIngredients.length > 0 && <div className="inventory-table" role="table">
            <div className="inventory-table-head" role="row"><span>Nguyên liệu</span><span>Tồn kho</span><span>Ngưỡng</span><span>Trạng thái</span><span>Thao tác</span></div>
            {filteredIngredients.map((i) => {
              const low = Number(i.stock) <= Number(i.reorderLevel);
              return <div className="inventory-table-row" role="row" key={i.id}>
                <span className="inventory-name"><b>{i.name}</b><small>Đơn vị tính: {i.unit}</small></span>
                <b>{i.stock} <small>{i.unit}</small></b>
                <span>{i.reorderLevel} <small>{i.unit}</small></span>
                <span className={low ? 'inventory-status low' : 'inventory-status'}>{low ? <><AlertTriangle size={13} /> Sắp hết</> : 'Ổn định'}</span>
                <span className="inventory-actions"><button className="btn soft" onClick={() => openRestock(i)}><PackagePlus size={14} /> Nhập</button><button className="round" title="Chỉnh sửa nguyên liệu" onClick={() => openEdit(i)}><Pencil size={14} /></button><button className="round danger" title="Xoá nguyên liệu" onClick={() => deleteIngredient(i.id)}><Trash2 size={14} /></button></span>
              </div>;
            })}
          </div>}
          {showCreate && <div className="inventory-entry-form">
            <div className="inventory-form-heading"><b>Thêm nguyên liệu mới</b><button className="round" title="Đóng" onClick={() => setShowCreate(false)}><X size={14} /></button></div>
            <label>Tên nguyên liệu<input placeholder="Ví dụ: Cà phê hạt" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
            <label>Đơn vị<input placeholder="kg, L, g..." value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} /></label>
            <label>Tồn đầu<input type="number" min="0" placeholder="Ví dụ: 5" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))} /></label>
            <label>Ngưỡng cảnh báo<input type="number" min="0" placeholder="Ví dụ: 1" value={form.reorderLevel} onChange={(e) => setForm((f) => ({ ...f, reorderLevel: e.target.value }))} /></label>
            <button className="btn dark" onClick={addIngredient}>
              <Plus size={13} /> Thêm
            </button>
          </div>
          }
          {restockTarget && <div className="inventory-action-form">
            <div className="inventory-form-heading"><div><b>Nhập kho: {restockTarget.name}</b><small>Tồn hiện tại: {restockTarget.stock} {restockTarget.unit}</small></div><button className="round" title="Đóng" onClick={() => setRestockTarget(null)}><X size={14} /></button></div>
            <label>Số lượng nhập thêm ({restockTarget.unit})<input type="number" min="0" placeholder="Ví dụ: 5" value={restockForm.amount} onChange={(e) => setRestockForm((f) => ({ ...f, amount: e.target.value }))} /></label>
            <label>Ghi chú nhập kho <input placeholder="Ví dụ: Nhà cung cấp A, phiếu nhập #001" value={restockForm.note} onChange={(e) => setRestockForm((f) => ({ ...f, note: e.target.value }))} /></label>
            <button className="btn dark" onClick={submitRestock}><PackagePlus size={14} /> Xác nhận nhập kho</button>
          </div>}
          {editTarget && <div className="inventory-action-form edit">
            <div className="inventory-form-heading"><div><b>Chỉnh sửa: {editTarget.name}</b><small>Thay đổi tồn thực tế chỉ dùng khi kiểm kê; nhập hàng dùng nút “Nhập”.</small></div><button className="round" title="Đóng" onClick={() => setEditTarget(null)}><X size={14} /></button></div>
            <label>Tên nguyên liệu<input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} /></label>
            <label>Đơn vị tính<input value={editForm.unit} onChange={(e) => setEditForm((f) => ({ ...f, unit: e.target.value }))} /></label>
            <label>Tồn thực tế<input type="number" min="0" value={editForm.stock} onChange={(e) => setEditForm((f) => ({ ...f, stock: e.target.value }))} /></label>
            <label>Ngưỡng cảnh báo<input type="number" min="0" value={editForm.reorderLevel} onChange={(e) => setEditForm((f) => ({ ...f, reorderLevel: e.target.value }))} /></label>
            <button className="btn dark" onClick={submitEdit}><Pencil size={14} /> Lưu thay đổi</button>
          </div>}
          {formError && <div className="form-error" style={{ marginTop: 10 }}>{formError}</div>}
        </div>

        <div className="panel">
          <h2>Công thức (BOM)</h2>
          <div className="field">
            <label>Chọn món</label>
            <select value={recipeForm.productId} onChange={(e) => setRecipeForm((f) => ({ ...f, productId: e.target.value }))}>
              <option value="">-- Chọn món --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {recipeForm.productId && (
            <>
              {(recipes[recipeForm.productId] || []).map((r) => (
                <div className="row" key={r.id}>
                  <div className="grow">
                    {r.ingredient.name} <small>{r.qtyPerUnit} {r.ingredient.unit} / ly</small>
                  </div>
                  <button className="round" onClick={() => deleteRecipe(r.id)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <select value={recipeForm.ingredientId} onChange={(e) => setRecipeForm((f) => ({ ...f, ingredientId: e.target.value }))} style={{ flex: 1 }}>
                  <option value="">-- Nguyên liệu --</option>
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Định lượng/ly"
                  style={{ width: 110 }}
                  value={recipeForm.qtyPerUnit}
                  onChange={(e) => setRecipeForm((f) => ({ ...f, qtyPerUnit: e.target.value }))}
                />
                <button className="btn dark" onClick={addRecipe}>
                  Thêm
                </button>
              </div>
            </>
          )}
        </div>

        <div className="panel">
          <h2>
            <History size={18} /> Lịch sử nhập kho
          </h2>
          <p className="muted" style={{ fontSize: 12, marginTop: -6, marginBottom: 10 }}>
            Nhân viên các bộ phận đều có thể nhập kho — danh sách này để đối chiếu ai đã nhập bao nhiêu, khi nào.
          </p>
          {movements.length === 0 ? (
            <p className="empty">Chưa có lượt nhập kho nào.</p>
          ) : (
            movements.map((m) => (
              <div className="row" key={m.id}>
                <div className="grow">
                  <b>
                    +{m.amount} {m.ingredient?.unit} {m.ingredient?.name}
                  </b>
                  <small>
                    {m.performedBy ? `${m.performedBy.fullName} (${ROLE_LABEL[m.performedBy.role] || m.performedBy.role})` : 'Không rõ người nhập'} · {formatDateTime(m.createdAt)}
                  </small>
                  {m.note && <small style={{ display: 'block' }}>Ghi chú: {m.note}</small>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </StaffShell>
  );
}
