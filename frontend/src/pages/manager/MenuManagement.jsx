import { useEffect, useState } from 'react';
import { Check, CircleOff, Coffee, Eye, EyeOff, ImagePlus, LoaderCircle, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';

const emptyForm = { name: '', description: '', imageUrl: '', categoryId: '', basePrice: '', available: true, sizes: [] };
const nonNegativeValue = (value) => (value === '' ? '' : Math.max(0, Number(value) || 0));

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
  const [productQuery, setProductQuery] = useState('');
  const [imageDragging, setImageDragging] = useState(false);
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
    setImageDragging(false);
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
    setImageDragging(false);
    setEditing(p.id);
  };

  const useProductImage = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      push('Vui lòng chọn một tệp ảnh hợp lệ.', 'error');
      return;
    }
    // Ảnh được lưu cùng dữ liệu món để dùng ổn định trên Docker/Render. Giới hạn trước
    // khi chuyển sang data URL để không làm request lưu món quá lớn.
    if (file.size > 900 * 1024) {
      push('Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 900 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      setForm((current) => ({ ...current, imageUrl: reader.result }));
      push('Đã chọn ảnh cho món. Bấm “Lưu món” để cập nhật.', 'success');
    };
    reader.onerror = () => push('Không thể đọc ảnh này. Vui lòng thử ảnh khác.', 'error');
    reader.readAsDataURL(file);
  };

  const saveProduct = async () => {
    if (!form.name.trim() || form.basePrice === '') {
      push('Nhập tên món và giá bán trước khi lưu.', 'error');
      return;
    }
    if (Number(form.basePrice) < 0) {
      push('Giá bán không thể là số âm.', 'error');
      return;
    }
    if (form.sizes.some((size) => Number(size.priceDelta || 0) < 0)) {
      push('Phụ thu của size không thể là số âm.', 'error');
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
    if (Number(newTopping.price) < 0) {
      push('Giá topping không thể là số âm.', 'error');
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
    if (Number(editingTopping.price) < 0) {
      push('Giá topping không thể là số âm.', 'error');
      return;
    }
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
    const nextValue = key === 'priceDelta' ? nonNegativeValue(value) : value;
    setForm((f) => ({ ...f, sizes: f.sizes.map((s, i) => (i === idx ? { ...s, [key]: nextValue } : s)) }));
  };
  const addSizeRow = () => setForm((f) => ({ ...f, sizes: [...f.sizes, { label: '', priceDelta: 0, isDefault: f.sizes.length === 0 }] }));
  const removeSizeRow = async (idx) => {
    if (!(await confirm({ message: 'Xoá size này khỏi món đang chỉnh sửa?', tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setForm((f) => ({ ...f, sizes: f.sizes.filter((_, i) => i !== idx) }));
  };

  const visibleProducts = (products || []).filter((product) => {
    const term = productQuery.trim().toLocaleLowerCase('vi-VN');
    if (!term) return true;
    return [product.name, product.category?.name]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase('vi-VN').includes(term));
  });

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top">
        <div>
          <h1>Quản lý thực đơn</h1>
        </div>
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="toolbar menu-products-toolbar">
            <h2>
              <Coffee size={18} /> Danh sách món
            </h2>
          </div>
          <div className="menu-product-controls">
          <div className="list-search menu-product-search">
            <Search size={15} />
            <input
              placeholder="Tìm theo tên món hoặc danh mục..."
              value={productQuery}
              onChange={(event) => setProductQuery(event.target.value)}
              aria-label="Tìm món"
            />
            {productQuery && (
              <button type="button" className="input-clear-btn" onClick={() => setProductQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
                <X size={13} />
              </button>
            )}
          </div>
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
                  {visibleProducts.map((p) => {
                    const automaticallySoldOut = outOfStockIds.has(p.id);
                    const soldOut = !p.available || automaticallySoldOut;
                    return (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.category?.name}</td>
                      <td>{formatVnd(p.basePrice)}</td>
                      <td>
                        <div className="menu-product-stock">
                          <span className={`catalog-availability${soldOut ? ' sold-out' : ''}`}>
                            {soldOut ? <CircleOff size={13} /> : <Check size={13} />}
                            {soldOut ? 'Hết hàng' : 'Đang bán'}
                          </span>
                        </div>
                      </td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button className="btn soft menu-availability-action" onClick={() => toggleAvailable(p)} disabled={submitting} title={p.available ? 'Tạm ngừng bán món này' : 'Mở bán lại khi món đã sẵn sàng'}>
                          {p.available ? <><EyeOff size={13} /> Tạm ngừng</> : <><Eye size={13} /> Mở bán</>}
                        </button>
                        <button className="round" onClick={() => openEdit(p)} disabled={submitting}>
                          <Pencil size={14} />
                        </button>
                        <button className="round danger" onClick={() => deleteProduct(p.id)} disabled={submitting}>
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                  {visibleProducts.length === 0 && (
                    <tr><td colSpan="5" className="menu-product-empty">Không tìm thấy món phù hợp.</td></tr>
                  )}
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
                      <input aria-label="Thứ tự danh mục" type="number" min="0" value={editingCategory.sortOrder} onChange={(e) => setEditingCategory((item) => ({ ...item, sortOrder: nonNegativeValue(e.target.value) }))} />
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
                      <input aria-label="Giá topping" type="number" min="0" value={editingTopping.price} onChange={(e) => setEditingTopping((item) => ({ ...item, price: nonNegativeValue(e.target.value) }))} />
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
              <input type="number" min="0" placeholder="Giá (đ)" style={{ width: 105 }} value={newTopping.price} onChange={(e) => setNewTopping((f) => ({ ...f, price: nonNegativeValue(e.target.value) }))} />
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
              <input type="number" min="0" step="1000" value={form.basePrice} placeholder="Ví dụ: 29000" onChange={(e) => setForm((f) => ({ ...f, basePrice: nonNegativeValue(e.target.value) }))} />
            </div>
            <div className="field">
              <label>Mô tả</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="field">
              <label>Ảnh món (tuỳ chọn)</label>
              <label
                className={`product-image-dropzone${imageDragging ? ' is-dragging' : ''}${form.imageUrl ? ' has-image' : ''}`}
                onDragEnter={() => setImageDragging(true)}
                onDragOver={(event) => { event.preventDefault(); setImageDragging(true); }}
                onDragLeave={() => setImageDragging(false)}
                onDrop={(event) => { event.preventDefault(); setImageDragging(false); useProductImage(event.dataTransfer.files?.[0]); }}
              >
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={(event) => useProductImage(event.target.files?.[0])} />
                {form.imageUrl ? <img src={form.imageUrl} alt="Xem trước ảnh món" /> : <ImagePlus size={22} />}
                <span>{form.imageUrl ? 'Bấm hoặc kéo ảnh khác vào để thay' : 'Kéo ảnh vào đây hoặc bấm để chọn'}</span>
                <small>PNG, JPG, WEBP, GIF hoặc SVG · tối đa 900 KB</small>
              </label>
              <div className="product-image-url-row">
                <span className="clearable-wrap"><input value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="Hoặc dán đường dẫn ảnh, ví dụ /img/menu/banh-flan.svg" />{form.imageUrl && (
                  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))} aria-label="Xóa ảnh" tabIndex={-1}>
                    <X size={13} />
                  </button>
                )}</span>
                <Upload size={15} aria-hidden="true" />
              </div>
            </div>

            <div className="option-group">
              <h4>Size (tuỳ chọn)</h4>
              {form.sizes.map((s, idx) => (
                <div className="menu-size-row" key={idx}>
                  <label><span>Tên size</span><input placeholder="VD: L" value={s.label} onChange={(e) => updateSizeRow(idx, 'label', e.target.value)} />{s.label && (
                    <button type="button" className="input-clear-btn" onClick={(event) => { event.preventDefault(); updateSizeRow(idx, 'label', ''); }} aria-label="Xóa" tabIndex={-1}>
                      <X size={13} />
                    </button>
                  )}</label>
                  <label><span>Phụ thu (đ)</span><input type="number" min="0" step="1000" placeholder="VD: 8.000" value={s.priceDelta} onChange={(e) => updateSizeRow(idx, 'priceDelta', e.target.value)} /></label>
                  <button className="round danger menu-size-remove" title="Xóa size" onClick={() => removeSizeRow(idx)}>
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
