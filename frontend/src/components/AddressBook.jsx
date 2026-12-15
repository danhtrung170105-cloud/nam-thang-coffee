import { useEffect, useState } from 'react';
import { LoaderCircle, LocateFixed, MapPin, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { locateCurrentAddress } from '../lib/geolocation';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import Loading from './Loading';
import { useLanguage } from '../lib/useLanguage';
import './address-book.css';

const EMPTY_FORM = { label: '', recipientName: '', phone: '', addressLine: '', isDefault: false };
const QUICK_LABELS = ['Nhà', 'Công ty', 'Khác'];

function AddressFormModal({ initial, isOnlyAddress, onClose, onSaved }) {
  const { push } = useToast();
  const [form, setForm] = useState(initial || EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const isEditingDefault = Boolean(initial?.isDefault);
  const english = useLanguage() === 'en';
  const lockDefault = isOnlyAddress || isEditingDefault;

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (error) setError('');
  };

  const useCurrentLocation = async () => {
    setError('');
    setLocating(true);
    try {
      const addressLine = await locateCurrentAddress({ lang: 'vi' });
      setForm((f) => ({ ...f, addressLine }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLocating(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.recipientName.trim() || !form.phone.trim() || !form.addressLine.trim()) {
      setError('Vui lòng nhập đủ tên người nhận, số điện thoại và địa chỉ.');
      return;
    }
    if (!/^(?:\+84|0)(?:3|5|7|8|9)\d{8}$/.test(form.phone.trim())) {
      setError('Số điện thoại Việt Nam không đúng định dạng.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        label: form.label.trim() || undefined,
        recipientName: form.recipientName.trim(),
        phone: form.phone.trim(),
        addressLine: form.addressLine.trim(),
        isDefault: lockDefault ? true : form.isDefault,
      };
      const saved = initial?.id
        ? await api.patch(`/auth/addresses/${initial.id}`, payload)
        : await api.post('/auth/addresses', payload);
      push(initial?.id ? 'Đã cập nhật địa chỉ' : 'Đã thêm địa chỉ mới', 'success');
      onSaved(saved);
    } catch (err) {
      setError(err.message || 'Không thể lưu địa chỉ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal address-form-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2>{initial?.id ? (english ? 'Edit address' : 'Sửa địa chỉ') : (english ? 'Add new address' : 'Thêm địa chỉ mới')}</h2>
          <button type="button" className="round" onClick={onClose} aria-label="Đóng"><X size={16} /></button>
        </div>
        <form onSubmit={submit} className="address-form" noValidate>
          {error && <div id="address-form-feedback" className="form-error" role="alert" aria-live="polite">{error}</div>}
          <div className="field">
            <label>Nhãn <span className="address-optional-label">(tuỳ chọn)</span></label>
            <div className="address-label-chips">
              {QUICK_LABELS.map((item) => (
                <button type="button" key={item} className={`option-pill${form.label === item ? ' selected' : ''}`} onClick={() => setForm((f) => ({ ...f, label: item }))}>
                  {item}
                </button>
              ))}
            </div>
            <span className="clearable-wrap"><input value={form.label} onChange={update('label')} placeholder="VD: Nhà, Công ty, Nhà bố mẹ..." maxLength={40} />{form.label && (
  <button type="button" className="input-clear-btn" onClick={() => update('label')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          </div>
          <div className="field">
            <label>Tên người nhận</label>
            <span className="clearable-wrap"><input value={form.recipientName} onChange={update('recipientName')} placeholder="VD: Nguyễn Minh Anh" required maxLength={80} />{form.recipientName && (
  <button type="button" className="input-clear-btn" onClick={() => update('recipientName')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          </div>
          <div className="field">
            <label>Số điện thoại</label>
            <span className="clearable-wrap"><input type="tel" inputMode="tel" value={form.phone} onChange={update('phone')} placeholder="VD: 0901234567" required aria-invalid={Boolean(error && !/^(?:\\+84|0)(?:3|5|7|8|9)\\d{8}$/.test(form.phone.trim()))} aria-describedby={error ? 'address-form-feedback' : undefined} />{form.phone && (
  <button type="button" className="input-clear-btn" onClick={() => update('phone')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          </div>
          <div className="field">
            <label>{english ? 'Address' : 'Địa chỉ'}</label>
            <div className="auth-input auth-input-address">
              <MapPin size={18} />
              <textarea rows={2} value={form.addressLine} onChange={update('addressLine')} placeholder={english ? 'House number, street, ward/commune...' : 'Số nhà, đường, phường/xã...'} maxLength={500} required />{form.addressLine && (
  <button type="button" className="input-clear-btn" style={{ alignSelf: 'flex-start', marginTop: 2 }} onClick={() => update('addressLine')({ target: { value: '' } })} aria-label="Xóa địa chỉ" tabIndex={-1}>
    <X size={13} />
  </button>
)}
            </div>
            <button type="button" className="auth-location-btn" onClick={useCurrentLocation} disabled={locating}>
              {locating ? <LoaderCircle size={15} className="spin" /> : <LocateFixed size={15} />}
              {locating ? (english ? 'Finding your location...' : 'Đang xác định vị trí...') : (english ? 'Use current location' : 'Dùng vị trí hiện tại')}
            </button>
          </div>
          <label className="address-default-check">
            <input type="checkbox" checked={lockDefault ? true : form.isDefault} disabled={lockDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} />
            {lockDefault ? 'Đây là địa chỉ mặc định' : 'Đặt làm địa chỉ mặc định'}
          </label>
          <button className="primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu địa chỉ'}
          </button>
        </form>
      </div>
    </div>
  );
}

// Sổ địa chỉ giao hàng kiểu Shopee, hiển thị trong trang "Thông tin & cài đặt": thêm, sửa,
// xoá, đặt địa chỉ mặc định — khách có thể lưu nhiều nơi (nhà, công ty...) thay vì chỉ một
// địa chỉ duy nhất như trước.
export default function AddressBook() {
  const { push } = useToast();
  const confirm = useConfirm();
  const [addresses, setAddresses] = useState(null);
  const [modalTarget, setModalTarget] = useState(null); // null = đóng, {} = thêm mới, {...} = sửa
  const [busyId, setBusyId] = useState(null);
  const english = useLanguage() === 'en';

  const load = () => {
    api.get('/auth/addresses').then(setAddresses).catch(() => setAddresses([]));
  };

  useEffect(load, []);

  const handleSaved = (saved) => {
    setModalTarget(null);
    setAddresses((current) => {
      const list = current || [];
      const exists = list.some((a) => a.id === saved.id);
      const next = exists ? list.map((a) => (a.id === saved.id ? saved : a)) : [...list, saved];
      // Nếu địa chỉ vừa lưu là mặc định, các địa chỉ khác phải tự bỏ cờ mặc định trên giao
      // diện ngay lập tức, không cần tải lại cả danh sách.
      return saved.isDefault ? next.map((a) => (a.id === saved.id ? a : { ...a, isDefault: false })) : next;
    });
  };

  const setDefault = async (address) => {
    if (address.isDefault || busyId) return;
    setBusyId(address.id);
    try {
      const updated = await api.patch(`/auth/addresses/${address.id}/default`);
      setAddresses((current) => (current || []).map((a) => (a.id === updated.id ? updated : { ...a, isDefault: false })));
      push('Đã đặt làm địa chỉ mặc định', 'success');
    } catch (err) {
      push(err.message || 'Không thể đặt địa chỉ mặc định', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const removeAddress = async (address) => {
    if (busyId) return;
    if (!(await confirm({ message: `Xoá địa chỉ "${address.label || address.addressLine}"?`, tone: 'danger', confirmLabel: 'Xoá' }))) return;
    setBusyId(address.id);
    try {
      await api.del(`/auth/addresses/${address.id}`);
      push('Đã xoá địa chỉ', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể xoá địa chỉ', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (addresses === null) return <Loading />;

  return (
    <div className="panel address-book">
      <div className="address-book-head">
        <h2><MapPin size={18} /> {english ? 'Address book' : 'Sổ địa chỉ'}</h2>
        <button type="button" className="btn dark address-book-add" onClick={() => setModalTarget({})}>
          <Plus size={15} /> {english ? 'Add address' : 'Thêm địa chỉ mới'}
        </button>
      </div>
      {addresses.length === 0 ? (
        <p className="empty">{english ? 'You have not saved an address yet. Add one to make future deliveries faster.' : 'Bạn chưa lưu địa chỉ nào. Thêm địa chỉ để đặt giao hàng nhanh hơn ở những lần sau.'}</p>
      ) : (
        <div className="address-list">
          {addresses.map((address) => (
            <div className={`address-card${address.isDefault ? ' is-default' : ''}`} key={address.id}>
              <div className="address-card-main">
                <div className="address-card-top">
                  {address.label && <span className="address-chip">{address.label}</span>}
                  {address.isDefault && <span className="address-default-badge"><Star size={11} /> Mặc định</span>}
                </div>
                <b>{address.recipientName} · {address.phone}</b>
                <p>{address.addressLine}</p>
              </div>
              <div className="address-card-actions">
                {!address.isDefault && (
                  <button type="button" onClick={() => setDefault(address)} disabled={busyId === address.id}>
                    Đặt làm mặc định
                  </button>
                )}
                <button type="button" onClick={() => setModalTarget(address)}><Pencil size={13} /> Sửa</button>
                <button type="button" className="address-card-delete" onClick={() => removeAddress(address)} disabled={busyId === address.id}><Trash2 size={13} /> Xoá</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {modalTarget && (
        <AddressFormModal
          initial={modalTarget.id ? modalTarget : null}
          isOnlyAddress={addresses.length === 0}
          onClose={() => setModalTarget(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
