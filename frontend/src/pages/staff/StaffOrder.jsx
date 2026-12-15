import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import StaffShell from '../../components/StaffShell';
import ProductModal from '../../components/ProductModal';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { formatVnd } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { staffNavForRole } from './nav';
import './staff-order.css';

export default function StaffOrder() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { push } = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [product, setProduct] = useState(null);
  const [items, setItems] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const nextLine = useRef(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setItems([]);
    Promise.all([api.get('/tables'), api.get('/products', { available: true }), api.get('/toppings')])
      .then(([tables, products, toppings]) => {
        if (!active) return;
        const table = tables.find((t) => t.code === code);
        if (!table) throw new Error('Không tìm thấy bàn.');
        setData({ table, products, toppings });
      }).catch((err) => active && setError(err.message || 'Không tải được thực đơn.'));
    return () => { active = false; };
  }, [code]);

  const addItem = (selected, options) => setItems((current) => [...current, {
    ...options, productId: selected.id, name: selected.name,
    key: ++nextLine.current,
  }]);
  const subtotal = items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);

  const submit = async () => {
    if (submitting.current || !items.length) return;
    if (!(await confirm(`Tạo đơn ${formatVnd(subtotal)} cho ${data.table.name}? Khách thanh toán tại quầy sau khi dùng món.`))) return;
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const order = await api.post('/orders/staff', {
        orderType: 'DINE_IN', tableCode: code, customerName: customerName.trim(),
        items: items.map(({ productId, quantity, size, toppings, sugar, ice, note: itemNote }) =>
          ({ productId, quantity, size, toppings, sugar, ice, note: itemNote })),
        note: note.trim(), paymentMethod: 'CASH', redeemPoints: 0,
      });
      push(`Đã tạo đơn #${order.code} cho ${data.table.name}`, 'success');
      navigate('/thu-ngan/ban', { replace: true });
    } catch (err) {
      setError(err.message || 'Không thể tạo đơn. Các món đã chọn vẫn được giữ lại.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return <StaffShell navItems={staffNavForRole(user?.role)}>
    <div className="work-top"><h1>Tạo đơn hộ khách · {code}</h1><button className="btn" disabled={busy} onClick={async () => {
      if (!items.length || await confirm('Bỏ các món đang chọn và quay lại sơ đồ bàn?')) navigate('/thu-ngan/ban');
    }}>Về sơ đồ bàn</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!data ? (error ? <button className="btn" onClick={() => window.location.reload()}>Tải lại</button> : <Loading />) : <>
      <p>Đơn của khách tại {data.table.name}. Nhân viên tạo: <b>{user?.fullName || user?.email}</b>. Thanh toán tại quầy; không sử dụng điểm thưởng của nhân viên.</p>
      <div className="staff-order-layout">
        <section className="panel"><h2>Chọn món</h2>
          <input className="staff-order-search" aria-label="Tìm món" placeholder="Tìm món..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="staff-order-products">{data.products.filter((p) => p.name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))).map((p) =>
            <button className="btn" key={p.id} disabled={busy || p.outOfStock || !p.available} onClick={() => setProduct(p)}><b>{p.name}</b><span>{p.outOfStock ? 'Hết hàng' : formatVnd(p.basePrice)}</span></button>
          )}</div>
        </section>
        <section className="panel"><h2>Đơn tại {code}</h2>
          <label>Tên khách (tuỳ chọn)<input maxLength={100} disabled={busy} placeholder="Khách vãng lai" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></label>
          {!items.length && <p>Chưa chọn món.</p>}
          {items.map((item) => <div className="staff-order-line" key={item.key}><div><b>{item.name} × {item.quantity}</b><small>{[item.size, item.sugar, item.ice, ...item.toppings, item.note].filter(Boolean).join(' · ')}</small><span>{formatVnd(item.unitPrice * item.quantity)}</span></div><button className="btn" disabled={busy} aria-label={`Xóa ${item.name}`} onClick={() => setItems((current) => current.filter((i) => i.key !== item.key))}>Xóa</button></div>)}
          <label>Ghi chú đơn<textarea maxLength={500} disabled={busy} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="staff-order-total">Tổng cộng <b>{formatVnd(subtotal)}</b></p>
          <button className="btn dark" disabled={busy || !items.length} onClick={submit}>{busy ? 'Đang tạo đơn…' : 'Xác nhận tạo đơn'}</button>
        </section>
      </div>
    </>}
    {product && <ProductModal product={product} toppings={data.toppings} onAdd={addItem} onClose={() => setProduct(null)} />}
  </StaffShell>;
}
