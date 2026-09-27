import { useEffect, useState } from 'react';
import { AlertTriangle, Check, History, LoaderCircle, Package, PackagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatDateTime, ROLE_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';

export default function InventoryManagement() {
  const [ingredients, setIngredients] = useState(null);
  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState({});
  const [recipeQuantities, setRecipeQuantities] = useState({});
  const [movements, setMovements] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({ amount: '', note: '' });
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', unit: '', stock: '', reorderLevel: '', reason: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: '', unit: '', stock: '', reorderLevel: '' });
  const [recipeForm, setRecipeForm] = useState({ productId: '', ingredientId: '', qtyPerUnit: '' });
  // Nguyên liệu/kho là service hay bị chậm khởi động (cold start) nhất trong hệ thống — không có
  // trạng thái này thì bấm nút xong màn hình đứng im, dễ tưởng nhầm là chưa bấm được, bấm thêm lần nữa.
  const [submitting, setSubmitting] = useState(false);
  const { push } = useToast();
  const confirm = useConfirm();

  const load = () => {
    api.get('/inventory/ingredients').then((data) => {
      setIngredients(data);
      setLoadError('');
    }).catch((error) => {
      setIngredients([]);
      setLoadError(error.message || 'Không thể kết nối tới dịch vụ kho.');
    });
    api.get('/products').then(setProducts).catch(() => setProducts([]));
    // Đối chiếu nhân viên đã nhập kho gì — vì giờ BARISTA/CASHIER cũng được nhập, không chỉ MANAGER/OWNER.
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
    setSubmitting(true);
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
    } finally {
      setSubmitting(false);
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
    setSubmitting(true);
    try {
      await api.patch(`/inventory/ingredients/${restockTarget.id}/stock`, { amount, note: restockForm.note.trim() || null });
      push(`Đã nhập thêm ${amount} ${restockTarget.unit} ${restockTarget.name}.`, 'success');
      setRestockTarget(null);
      load();
    } catch (error) {
      push(error.message || 'Không thể nhập kho.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (ingredient) => {
    setRestockTarget(null);
    setEditTarget(ingredient);
    setEditForm({ name: ingredient.name || '', unit: ingredient.unit || '', stock: ingredient.stock ?? '', reorderLevel: ingredient.reorderLevel ?? '', reason: '' });
  };

  const submitEdit = async () => {
    if (!editForm.name.trim() || !editForm.unit.trim()) {
      push('Cần nhập tên và đơn vị của nguyên liệu.', 'error');
      return;
    }
    // MỚI (điều chỉnh kho có lý do — mục 12 quy trình quản lý nguyên liệu): tồn thay đổi
    // (kiểm kê/hao hụt/hư hỏng...) thì bắt buộc ghi lý do, server sẽ lưu lại thành lịch sử
    // biến động kho có dấu (âm nếu giảm, dương nếu tăng) thay vì sửa lặng lẽ không dấu vết.
    const stockChanged = Number(editForm.stock) !== Number(editTarget.stock);
    if (stockChanged && !editForm.reason.trim()) {
      push('Tồn kho thay đổi — vui lòng nhập lý do (kiểm kê, hao hụt, hư hỏng...).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`/inventory/ingredients/${editTarget.id}`, {
        name: editForm.name.trim(),
        unit: editForm.unit.trim(),
        stock: Number(editForm.stock),
        reorderLevel: Number(editForm.reorderLevel),
        reason: editForm.reason.trim() || null,
      });
      push(`Đã cập nhật ${editForm.name.trim()}.`, 'success');
      setEditTarget(null);
      load();
    } catch (error) {
      push(error.message || 'Không thể cập nhật nguyên liệu.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteIngredient = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await api.del(`/inventory/ingredients/${deleteTarget.id}`);
      push(`Đã xoá ${deleteTarget.name} khỏi kho.`, 'success');
      setDeleteTarget(null);
      load();
    } catch (err) {
      push('Không thể xoá — có công thức đang dùng nguyên liệu này', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // addRecipe/deleteRecipe trước đây không có try/catch — nếu API lỗi thì nút bấm im lặng,
  // trông như chưa bấm được. Giờ báo lỗi bằng toast giống mọi thao tác khác trong trang.
  const addRecipe = async () => {
    if (!recipeForm.productId || !recipeForm.ingredientId || !recipeForm.qtyPerUnit) return;
    setSubmitting(true);
    try {
      await api.post('/inventory/recipes', {
        productId: Number(recipeForm.productId),
        ingredientId: Number(recipeForm.ingredientId),
        qtyPerUnit: Number(recipeForm.qtyPerUnit),
      });
      setRecipeForm((f) => ({ ...f, ingredientId: '', qtyPerUnit: '' }));
      await loadRecipe(recipeForm.productId);
    } catch (error) {
      push(error.message || 'Không thể thêm nguyên liệu vào công thức.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteRecipe = async (id) => {
    if (!(await confirm({ message: 'Xoá nguyên liệu này khỏi công thức của món?', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/inventory/recipes/${id}`);
      await loadRecipe(recipeForm.productId);
    } catch (error) {
      push(error.message || 'Không thể xoá khỏi công thức.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const saveRecipeQuantity = async (recipe) => {
    const qtyPerUnit = Number(recipeQuantities[recipe.id] ?? recipe.qtyPerUnit);
    if (!qtyPerUnit || qtyPerUnit <= 0) {
      push('Định lượng phải lớn hơn 0.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`/inventory/recipes/${recipe.id}`, { qtyPerUnit });
      setRecipeQuantities((draft) => {
        const next = { ...draft };
        delete next[recipe.id];
        return next;
      });
      push(`Đã cập nhật định lượng ${recipe.ingredient.name}.`, 'success');
      await loadRecipe(recipeForm.productId);
    } catch (error) {
      push(error.message || 'Không thể cập nhật định lượng công thức.', 'error');
    } finally {
      setSubmitting(false);
    }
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
            <button className="btn dark" onClick={() => { setShowCreate(true); setRestockTarget(null); setEditTarget(null); }} disabled={submitting}><Plus size={14} /> Thêm nguyên liệu</button>
          </div>
          {loadError && <div className="form-error">Không thể tải kho: {loadError} Kiểm tra VITE_INVENTORY_API_URL và Inventory Service.</div>}
          {ingredients.length > 3 && (
            <div className="list-search" style={{ marginBottom: 10 }}>
              <Search size={15} />
              <input placeholder="Tìm nguyên liệu..." value={query} onChange={(e) => setQuery(e.target.value)} />{query && (
  <button type="button" className="input-clear-btn" onClick={() => setQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
    <X size={13} />
  </button>
)}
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
                <span className="inventory-actions"><button className="btn soft" onClick={() => openRestock(i)} disabled={submitting}><PackagePlus size={14} /> Nhập</button><button className="round" title="Chỉnh sửa nguyên liệu" onClick={() => openEdit(i)} disabled={submitting}><Pencil size={14} /></button><button className="round danger" title="Xoá nguyên liệu" onClick={() => setDeleteTarget(i)} disabled={submitting}><Trash2 size={14} /></button></span>
              </div>;
            })}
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
                    <b>{r.ingredient.name}</b> <small>Định lượng mặc định / ly</small>
                  </div>
                  <input
                    aria-label={`Định lượng ${r.ingredient.name}`}
                    type="number"
                    min="0"
                    step="0.001"
                    value={recipeQuantities[r.id] ?? r.qtyPerUnit}
                    onChange={(e) => setRecipeQuantities((draft) => ({ ...draft, [r.id]: e.target.value }))}
                    style={{ width: 92 }}
                  />
                  <small style={{ minWidth: 28 }}>{r.ingredient.unit}/ly</small>
                  <button className="round" title="Lưu định lượng" onClick={() => saveRecipeQuantity(r)} disabled={submitting}>
                    <Check size={13} />
                  </button>
                  <button className="round" onClick={() => deleteRecipe(r.id)} disabled={submitting}>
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
                <button className="btn dark" onClick={addRecipe} disabled={submitting}>
                  {submitting ? <LoaderCircle className="spin" size={14} /> : 'Thêm'}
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
                    {Number(m.amount) >= 0 ? '+' : ''}{m.amount} {m.ingredient?.unit} {m.ingredient?.name}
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

      {showCreate && <div className="inventory-dialog-backdrop" role="presentation"><section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="create-ingredient-title"><div className="inventory-dialog-header"><div><span>THIẾT LẬP KHO</span><h2 id="create-ingredient-title">Thêm nguyên liệu mới</h2><p>Khai báo nguyên liệu và mức tồn ban đầu.</p></div><button className="round" title="Đóng" onClick={() => setShowCreate(false)}><X size={16} /></button></div><div className="inventory-entry-form"><label>Tên nguyên liệu<span className="clearable-wrap"><input placeholder="Ví dụ: Cà phê hạt" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />{form.name && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><label>Đơn vị<span className="clearable-wrap"><input placeholder="kg, L, g..." value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} />{form.unit && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, unit: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><label>Tồn đầu<input type="number" min="0" placeholder="Ví dụ: 5" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))} /></label><label>Ngưỡng cảnh báo<input type="number" min="0" placeholder="Ví dụ: 1" value={form.reorderLevel} onChange={(e) => setForm((f) => ({ ...f, reorderLevel: e.target.value }))} /></label><button className="btn dark" onClick={addIngredient} disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={14} /> : <Plus size={13} />} Thêm nguyên liệu</button></div></section></div>}
      {restockTarget && <div className="inventory-dialog-backdrop" role="presentation"><section className="inventory-dialog inventory-dialog-small" role="dialog" aria-modal="true" aria-labelledby="restock-title"><div className="inventory-dialog-header"><div><span>NHẬP KHO</span><h2 id="restock-title">{restockTarget.name}</h2><p>Tồn hiện tại: <b>{restockTarget.stock} {restockTarget.unit}</b></p></div><button className="round" title="Đóng" onClick={() => setRestockTarget(null)}><X size={16} /></button></div><div className="inventory-dialog-form"><label>Số lượng nhập thêm ({restockTarget.unit})<input autoFocus type="number" min="0" placeholder="Ví dụ: 5" value={restockForm.amount} onChange={(e) => setRestockForm((f) => ({ ...f, amount: e.target.value }))} /></label><label>Ghi chú nhập kho <span className="clearable-wrap"><input placeholder="Ví dụ: Nhà cung cấp A, phiếu nhập #001" value={restockForm.note} onChange={(e) => setRestockForm((f) => ({ ...f, note: e.target.value }))} />{restockForm.note && (
  <button type="button" className="input-clear-btn" onClick={() => setRestockForm((f) => ({ ...f, note: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><button className="btn dark" onClick={submitRestock} disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={14} /> : <PackagePlus size={14} />} {submitting ? 'Đang xử lý…' : 'Xác nhận nhập kho'}</button></div></section></div>}
      {editTarget && <div className="inventory-dialog-backdrop" role="presentation"><section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-ingredient-title"><div className="inventory-dialog-header"><div><span>CHỈNH SỬA NGUYÊN LIỆU</span><h2 id="edit-ingredient-title">{editTarget.name}</h2><p>Chỉ thay đổi tồn thực tế khi kiểm kê; nhập hàng dùng nút “Nhập”.</p></div><button className="round" title="Đóng" onClick={() => setEditTarget(null)}><X size={16} /></button></div><div className="inventory-dialog-form inventory-edit-grid"><label>Tên nguyên liệu<span className="clearable-wrap"><input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />{editForm.name && (
  <button type="button" className="input-clear-btn" onClick={() => setEditForm((f) => ({ ...f, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><label>Đơn vị tính<span className="clearable-wrap"><input value={editForm.unit} onChange={(e) => setEditForm((f) => ({ ...f, unit: e.target.value }))} />{editForm.unit && (
  <button type="button" className="input-clear-btn" onClick={() => setEditForm((f) => ({ ...f, unit: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><label>Tồn thực tế<input type="number" min="0" value={editForm.stock} onChange={(e) => setEditForm((f) => ({ ...f, stock: e.target.value }))} /></label><label>Ngưỡng cảnh báo<input type="number" min="0" value={editForm.reorderLevel} onChange={(e) => setEditForm((f) => ({ ...f, reorderLevel: e.target.value }))} /></label><label>Lý do thay đổi tồn <small>(bắt buộc nếu đổi số tồn — ví dụ: kiểm kê, hao hụt, hư hỏng, đổ vỡ)</small><span className="clearable-wrap"><input placeholder="Ví dụ: Hư hỏng/hao hụt" value={editForm.reason} onChange={(e) => setEditForm((f) => ({ ...f, reason: e.target.value }))} />{editForm.reason && (
  <button type="button" className="input-clear-btn" onClick={() => setEditForm((f) => ({ ...f, reason: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></label><button className="btn dark" onClick={submitEdit} disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={14} /> : <Pencil size={14} />} {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div></section></div>}
      {deleteTarget && <div className="inventory-dialog-backdrop" role="presentation"><section className="inventory-dialog inventory-dialog-confirm" role="alertdialog" aria-modal="true" aria-labelledby="delete-ingredient-title"><div className="inventory-dialog-header"><div><span>XOÁ NGUYÊN LIỆU</span><h2 id="delete-ingredient-title">Xác nhận xoá</h2><p>Bạn có chắc muốn xoá <b>{deleteTarget.name}</b> khỏi kho? Không thể hoàn tác thao tác này.</p></div><button className="round" title="Đóng" onClick={() => setDeleteTarget(null)}><X size={16} /></button></div><div className="inventory-confirm-actions"><button className="btn soft" onClick={() => setDeleteTarget(null)} disabled={submitting}>Huỷ</button><button className="btn danger" onClick={deleteIngredient} disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={14} /> : <Trash2 size={14} />} {submitting ? 'Đang xoá…' : 'Xoá nguyên liệu'}</button></div></section></div>}
    </StaffShell>
  );
}
