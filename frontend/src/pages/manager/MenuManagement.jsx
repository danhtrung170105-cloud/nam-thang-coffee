import { useEffect, useState } from 'react';
import { Check, Coffee, Eye, EyeOff, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const emptyForm = { name: '', description: '', imageUrl: '', categoryId: '', basePrice: '', available: true, sizes: [] };

export default function MenuManagement() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState(null);
  const [toppings, setToppings] = useState([]);
  const [newCategory, setNewCategory] = useState('');
  const [newTopping, setNewTopping] = useState({ name: '', price: '' });
  const [editing, setEditing] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingTopping, setEditingTopping] = useState(null);
  const [form, setForm] = useState(emptyForm);
  // catalog-service cũng hay cold-start như inventory — không có cờ này thì bấm Lưu/Xoá/Thêm
  // xong màn hình đứng im, dễ tưởng bấm chưa trúng và bấm lặp lại nhiều lần.
  const [submitting, setSubmitting] = useState(false);
  const [outOfStockIds, setOutOfStockIds] = useState(new Set());
  const { push } = useToast();
  const confirm = useConfirm();

  const load = () => {
    api.get('/categories').then(setCategories).catch(() => setCategories([]));
    api.get('/products').then(setProducts).catch(() => setProducts([]));
    api.get('/toppings').then(setToppings).catch(() => setToppings([]));
    // MỚI: món nào đang tự động ẩn khỏi thực đơn khách do thiếu nguyên liệu (khác nút
    // "Đánh dấu hết hàng" thủ công) — xem InventoryController.outOfStockProducts().
    // Lỗi (kho chưa sẵn sàng...) thì bỏ qua, không chặn trang quản lý món.
    api.get('/inventory/out-of-stock-products').then((ids) => setOutOfStockIds(new Set(ids || []))).catch(() => setOutOfStockIds(new Set()));
  };

  useEffect(load, []);
  // MỚI: tự làm mới khi món/danh mục/topping bị đổi từ nơi khác (tab khác, thiết bị khác) —
  // xem CatalogEventsProducer (catalog-service) + CatalogInventoryFanoutConsumer (realtime-service).
  useRealtime('/topic/catalog', load);

  const openCreate = () => {
    setForm({ ...emptyForm, categoryId: categories[0]?.id || '' });
    setEditing('new');
  };

  const openEdit = (p) => {
    setForm({
      name: p.name,
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      categoryId: p.category?.id || '',
      basePrice: p.basePrice,
      available: p.available,
      sizes: p.sizes || [],
    });
    setEditing(p.id);
  };

  const saveProduct = async () => {
    if (!form.name.trim() || form.basePrice === '') {
      push('Nhập tên món và giá bán trước khi lưu.', 'error');
      return;
    }
    const payload = {
      name: form.name,
      description: form.description,
      imageUrl: form.imageUrl,
      categoryId: Number(form.categoryId) || null,
      basePrice: Number(form.basePrice),
      available: form.available,
      sizes: form.sizes.map((s) => ({ label: s.label, priceDelta: Number(s.priceDelta || 0), isDefault: !!s.isDefault })),
    };
    setSubmitting(true);
    try {
      if (editing === 'new') {
        await api.post('/products', payload);
        push('Đã thêm món mới', 'success');
      } else {
        await api.patch(`/products/${editing}`, payload);
        push('Đã cập nhật món', 'success');
      }
      setEditing(null);
      load();
    } catch (err) {
      push(err.message || 'Không thể lưu món', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteProduct = async (id) => {
    if (!(await confirm({ message: 'Xoá món này khỏi thực đơn? Thao tác này không thể hoàn tác.', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/products/${id}`);
      load();
    } catch (err) {
      push(err.message || 'Không thể xoá món', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAvailable = async (p) => {
    setSubmitting(true);
    try {
      const updated = await api.patch(`/products/${p.id}/availability`, null, { available: !p.available });
      setProducts((items) => (items || []).map((item) => item.id === p.id ? updated : item));
      push(p.available ? `${p.name} đã được đánh dấu hết hàng.` : `${p.name} đã được mở bán lại.`, 'success');
    } catch (err) {
      push(err.message || 'Không thể cập nhật', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const addCategory = async () => {
    if (!newCategory.trim()) return;
    setSubmitting(true);
    try {
      await api.post('/categories', { name: newCategory.trim(), sortOrder: categories.length + 1 });
      setNewCategory('');
      load();
    } catch (err) {
      push(err.message || 'Không thể thêm danh mục', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteCategory = async (id) => {
    if (!(await confirm({ message: 'Xoá danh mục này? Hãy chắc rằng danh mục không còn món nào.', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/categories/${id}`);
      load();
    } catch (err) {
      push('Không thể xoá — có thể còn món thuộc danh mục này', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const saveCategory = async () => {
    if (!editingCategory?.name.trim()) return;
    setSubmitting(true);
    try {
      await api.patch(`/categories/${editingCategory.id}`, {
        name: editingCategory.name.trim(),
        sortOrder: Number(editingCategory.sortOrder) || 0,
      });
      setEditingCategory(null);
      push('Đã cập nhật danh mục', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật danh mục', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const addTopping = async () => {
    if (!newTopping.name.trim() || newTopping.price === '') {
      push('Nhập tên và giá topping trước khi thêm.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/toppings', { name: newTopping.name.trim(), price: Number(newTopping.price), available: true });
      setNewTopping({ name: '', price: '' });
      load();
    } catch (err) {
      push(err.message || 'Không thể thêm topping', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteTopping = async (id) => {
    if (!(await confirm({ message: 'Xoá topping này? Thao tác này không thể hoàn tác.', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setSubmitting(true);
    try {
      await api.del(`/toppings/${id}`);
      load();
    } catch (err) {
      push(err.message || 'Không thể xoá topping', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const saveTopping = async () => {
    if (!editingTopping?.name.trim()) return;
    setSubmitting(true);
    try {
      await api.patch(`/toppings/${editingTopping.id}`, {
        name: editingTopping.name.trim(),
        price: Number(editingTopping.price) || 0,
        available: editingTopping.available,
      });
      setEditingTopping(null);
      push('Đã cập nhật topping', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật topping', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleTopping = async (topping) => {
    setSubmitting(true);
    try {
      await api.patch(`/toppings/${topping.id}`, { ...topping, available: !topping.available });
      push(topping.available ? `${topping.name} đã được đánh dấu hết hàng` : `${topping.name} đã bán lại`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể cập nhật tình trạng topping', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const updateSizeRow = (idx, key, value) => {
    setForm((f) => ({ ...f, sizes: f.sizes.map((s, i) => (i === idx ? { ...s, [key]: value } : s)) }));
  };
  const addSizeRow = () => setForm((f) => ({ ...f, sizes: [...f.sizes, { label: '', priceDelta: 0, isDefault: f.sizes.length === 0 }] }));
  const removeSizeRow = async (idx) => {
    if (!(await confirm({ message: 'Xoá size này khỏi món đang chỉnh sửa?', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setForm((f) => ({ ...f, sizes: f.sizes.filter((_, i) => i !== idx) }));
  };

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Quản lý thực đơn</h1>
          <p>Danh mục, món, size và topping.</p>
        </div>
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="toolbar">
            <h2>
              <Coffee size={18} /> Danh sách món
            </h2>
            <button className="btn dark" onClick={openCreate} disabled={submitting}>
              <Plus size={14} /> Thêm món
            </button>
          </div>
          {products === null ? (
            <Loading />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Món</th>
                    <th>Danh mục</th>
                    <th>Giá</th>
                    <th>Trạng thái</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.category?.name}</td>
                      <td>{formatVnd(p.basePrice)}</td>
                      <td>
                        <button className={`btn ${p.available ? '' : 'danger'}`} onClick={() => toggleAvailable(p)} disabled={submitting} title={p.available ? 'Ẩn món này khỏi thực đơn khách' : 'Đưa món trở lại thực đơn khách'}>
                          {p.available ? <><EyeOff size={13} /> Đánh dấu hết hàng</> : <><Eye size={13} /> Bán lại</>}
                        </button>
                        {p.available && outOfStockIds.has(p.id) && (
                          <span className="catalog-availability sold-out" style={{ marginLeft: 6 }} title="Tồn kho nguyên liệu hiện không đủ pha 1 phần nên món đang tự ẩn khỏi thực đơn khách, dù bạn chưa tắt tay. Kiểm tra lại tồn kho ở trang Quản lý kho nếu thấy sai.">
                            Hết nguyên liệu (tự động)
                          </span>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button className="round" onClick={() => openEdit(p)} disabled={submitting}>
                          <Pencil size={14} />
                        </button>
                        <button className="round danger" onClick={() => deleteProduct(p.id)} disabled={submitting}>
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <div className="panel">
            <h2>Danh mục</h2>
            {categories.map((c) => (
              <div className="row" key={c.id}>
                <div className="grow">
                  {editingCategory?.id === c.id ? (
                    <div className="catalog-inline-edit">
                      <span className="clearable-wrap"><input aria-label="Tên danh mục" value={editingCategory.name} onChange={(e) => setEditingCategory((item) => ({ ...item, name: e.target.value }))} />{editingCategory.name && (
  <button type="button" className="input-clear-btn" onClick={() => setEditingCategory((item) => ({ ...item, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
                      <input aria-label="Thứ tự danh mục" type="number" value={editingCategory.sortOrder} onChange={(e) => setEditingCategory((item) => ({ ...item, sortOrder: e.target.value }))} />
                    </div>
                  ) : c.name}
                </div>
                {editingCategory?.id === c.id ? <><button className="round" title="Lưu danh mục" onClick={saveCategory} disabled={submitting}><Check size={14} /></button><button className="round" title="Huỷ" onClick={() => setEditingCategory(null)} disabled={submitting}><X size={14} /></button></> : <button className="round" title="Sửa danh mục" onClick={() => setEditingCategory({ id: c.id, name: c.name, sortOrder: c.sortOrder })} disabled={submitting}><Pencil size={13} /></button>}
                <button className="round danger" title="Xoá danh mục" onClick={() => deleteCategory(c.id)} disabled={submitting}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input placeholder="Tên danh mục mới" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />{newCategory && (
  <button type="button" className="input-clear-btn" onClick={() => setNewCategory('')} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}
              <button className="btn dark" onClick={addCategory} disabled={submitting}>
                {submitting ? <LoaderCircle className="spin" size={14} /> : 'Thêm'}
              </button>
            </div>
          </div>

          <div className="panel">
            <h2>Topping</h2>
            {toppings.map((t) => (
              <div className="row" key={t.id}>
                <div className="grow">
                  {editingTopping?.id === t.id ? (
                    <div className="catalog-inline-edit">
                      <span className="clearable-wrap"><input aria-label="Tên topping" value={editingTopping.name} onChange={(e) => setEditingTopping((item) => ({ ...item, name: e.target.value }))} />{editingTopping.name && (
  <button type="button" className="input-clear-btn" onClick={() => setEditingTopping((item) => ({ ...item, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
                      <input aria-label="Giá topping" type="number" value={editingTopping.price} onChange={(e) => setEditingTopping((item) => ({ ...item, price: e.target.value }))} />
                    </div>
                  ) : <>{t.name} <small>{formatVnd(t.price)}</small></>}
                </div>
                {editingTopping?.id === t.id ? <><button className="round" title="Lưu topping" onClick={saveTopping} disabled={submitting}><Check size={14} /></button><button className="round" title="Huỷ" onClick={() => setEditingTopping(null)} disabled={submitting}><X size={14} /></button></> : <><button className={`catalog-availability ${t.available ? '' : 'sold-out'}`} onClick={() => toggleTopping(t)} disabled={submitting} title={t.available ? 'Đánh dấu topping hết hàng' : 'Bán lại topping'}>{t.available ? 'Đang bán' : 'Hết hàng'}</button><button className="round" title="Sửa topping" onClick={() => setEditingTopping({ id: t.id, name: t.name, price: t.price, available: t.available })} disabled={submitting}><Pencil size={13} /></button></>}
                <button className="round danger" onClick={() => deleteTopping(t.id)} disabled={submitting}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input placeholder="Tên topping" value={newTopping.name} onChange={(e) => setNewTopping((f) => ({ ...f, name: e.target.value }))} />{newTopping.name && (
  <button type="button" className="input-clear-btn" onClick={() => setNewTopping((f) => ({ ...f, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}
              <input type="number" min="0" placeholder="Giá (đ)" style={{ width: 105 }} value={newTopping.price} onChange={(e) => setNewTopping((f) => ({ ...f, price: e.target.value }))} />
              <button className="btn dark" onClick={addTopping} disabled={submitting}>
                {submitting ? <LoaderCircle className="spin" size={14} /> : 'Thêm'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing === 'new' ? 'Thêm món mới' : 'Sửa món'}</h2>
              <button className="round" onClick={() => setEditing(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="field">
              <label>Tên món</label>
              <span className="clearable-wrap"><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />{form.name && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, name: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </div>
            <div className="field">
              <label>Danh mục</label>
              <select value={form.categoryId} onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Giá cơ bản (đ)</label>
              <input type="number" min="0" value={form.basePrice} placeholder="Ví dụ: 29000" onChange={(e) => setForm((f) => ({ ...f, basePrice: e.target.value }))} />
            </div>
            <div className="field">
              <label>Mô tả</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="field">
              <label>Đường dẫn ảnh (tuỳ chọn)</label>
              <span className="clearable-wrap"><input value={form.imageUrl} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} />{form.imageUrl && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
            </div>

            <div className="option-group">
              <h4>Size (tuỳ chọn)</h4>
              {form.sizes.map((s, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                  <input placeholder="Tên size" value={s.label} onChange={(e) => updateSizeRow(idx, 'label', e.target.value)} style={{ width: 90 }} />{s.label && (
  <button type="button" className="input-clear-btn" onClick={() => updateSizeRow(idx, 'label', '')} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}
                  <input type="number" placeholder="+ giá" value={s.priceDelta} onChange={(e) => updateSizeRow(idx, 'priceDelta', e.target.value)} style={{ width: 90 }} />
                  <button className="round danger" onClick={() => removeSizeRow(idx)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button className="btn" onClick={addSizeRow}>
                <Plus size={13} /> Thêm size
              </button>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13 }}>
              <input type="checkbox" checked={form.available} onChange={(e) => setForm((f) => ({ ...f, available: e.target.checked }))} />
              Đang bán
            </label>

            <button className="primary" onClick={saveProduct} disabled={submitting}>
              {submitting ? <LoaderCircle className="spin" size={14} /> : null} {submitting ? 'Đang lưu…' : 'Lưu món'}
            </button>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
