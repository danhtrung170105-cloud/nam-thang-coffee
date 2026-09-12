import { useEffect, useState } from 'react';
import { AlertTriangle, History, Package, Plus, Search, Trash2 } from 'lucide-react';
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
  const [query, setQuery] = useState('');
  const [form, setForm] = useState({ name: '', unit: '', stock: 0, reorderLevel: 0 });
  const [recipeForm, setRecipeForm] = useState({ productId: '', ingredientId: '', qtyPerUnit: '' });
  const { push } = useToast();

  const load = () => {
    api.get('/inventory/ingredients').then(setIngredients).catch(() => setIngredients([]));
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
    if (!form.name.trim()) return;
    await api.post('/inventory/ingredients', { name: form.name, unit: form.unit, stock: Number(form.stock), reorderLevel: Number(form.reorderLevel) });
    setForm({ name: '', unit: '', stock: 0, reorderLevel: 0 });
    load();
  };

  const updateStock = async (ingredient, stock) => {
    await api.patch(`/inventory/ingredients/${ingredient.id}`, { ...ingredient, stock: Number(stock) });
    load();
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
          <h2>
            <Package size={18} /> Nguyên liệu
          </h2>
          {ingredients.length > 3 && (
            <div className="list-search" style={{ marginBottom: 10 }}>
              <Search size={15} />
              <input placeholder="Tìm nguyên liệu..." value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
          {filteredIngredients.length === 0 && <p className="empty">Không tìm thấy nguyên liệu phù hợp.</p>}
          {filteredIngredients.map((i) => (
            <div className="row" key={i.id}>
              <div className="grow">
                <b>{i.name}</b>
                <small>
                  Đơn vị: {i.unit} · Ngưỡng cảnh báo: {i.reorderLevel}
                </small>
                {Number(i.stock) <= Number(i.reorderLevel) && (
                  <small className="warning" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <AlertTriangle size={12} /> Sắp hết
                  </small>
                )}
              </div>
              <input
                type="number"
                defaultValue={i.stock}
                style={{ width: 90 }}
                onBlur={(e) => updateStock(i, e.target.value)}
              />
              <button className="round" onClick={() => deleteIngredient(i.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <input placeholder="Tên nguyên liệu" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} style={{ width: 140 }} />
            <input placeholder="Đơn vị (kg, L...)" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} style={{ width: 100 }} />
            <input type="number" placeholder="Tồn kho" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))} style={{ width: 90 }} />
            <input type="number" placeholder="Ngưỡng cảnh báo" value={form.reorderLevel} onChange={(e) => setForm((f) => ({ ...f, reorderLevel: e.target.value }))} style={{ width: 110 }} />
            <button className="btn dark" onClick={addIngredient}>
              <Plus size={13} /> Thêm
            </button>
          </div>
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
