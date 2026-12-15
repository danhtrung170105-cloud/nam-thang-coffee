import { useEffect, useMemo, useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { formatVnd } from '../lib/format';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { localizeCategoryName, localizePreference, localizeProductName, localizeToppingName, productDescription } from '../lib/productCopy';
import { useLanguage } from '../lib/useLanguage';

export default function ProductModal({ product, toppings, onClose, initialQuantity = 1, onAdd }) {
  const { addItem } = useCart();
  const { push } = useToast();
  const [size, setSize] = useState(null);
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [sugar, setSugar] = useState(null);
  const [ice, setIce] = useState(null);
  const [note, setNote] = useState('');
  // MỚI (quy trình quản lý nguyên liệu, mục 5): số phần tối đa món này còn pha được theo
  // tồn kho + công thức hiện tại. null = chưa tải xong hoặc món không quản lý theo kho
  // (chưa khai báo công thức) — khi đó không giới hạn ở đây, chỉ dựa vào chốt chặn lúc
  // thật sự đặt hàng (xem OrderService.appendItems() bên order-service).
  const [maxQty, setMaxQty] = useState(null);
  const english = useLanguage() === 'en';

  useEffect(() => {
    let active = true;
    api.get('/inventory/max-sellable-quantities').then((map) => {
      if (!active) return;
      const value = map && Object.prototype.hasOwnProperty.call(map, product.id) ? Number(map[product.id]) : null;
      setMaxQty(Number.isFinite(value) ? value : null);
    }).catch(() => { if (active) setMaxQty(null); });
    return () => { active = false; };
  }, [product.id]);

  useEffect(() => {
    if (maxQty != null && quantity > maxQty) setQuantity(Math.max(1, maxQty));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxQty]);

  const availableToppings = (toppings || []).filter((t) => t.available);
  const isDrink = !/bánh|ăn nhẹ/i.test(product.category?.name || '');

  const unitPrice = useMemo(() => {
    let price = Number(product.basePrice);
    if (size) {
      const s = product.sizes.find((x) => x.label === size);
      if (s) price += Number(s.priceDelta);
    }
    selectedToppings.forEach((name) => {
      const t = availableToppings.find((x) => x.name === name);
      if (t) price += Number(t.price);
    });
    return price;
  }, [product, size, selectedToppings, availableToppings]);

  const toggleTopping = (name) => {
    setSelectedToppings((prev) => (prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]));
  };

  const handleAdd = () => {
    const safeQuantity = quantity === '' || Number(quantity) < 1 ? 1 : Number(quantity);
    if (safeQuantity !== quantity) setQuantity(safeQuantity);
    if (maxQty != null && safeQuantity > maxQty) {
      push(maxQty === 0 ? 'Món này hiện tạm hết nguyên liệu.' : `Nguyên liệu hiện chỉ còn đủ phục vụ tối đa ${maxQty} phần.`, 'error');
      return;
    }
    if (product.sizes?.length > 0 && !size) {
      push('Vui lòng chọn size trước khi thêm vào giỏ', 'error');
      return;
    }
    if (isDrink && !sugar) {
      push('Vui lòng chọn mức đường trước khi thêm vào giỏ', 'error');
      return;
    }
    if (isDrink && !ice) {
      push('Vui lòng chọn mức đá trước khi thêm vào giỏ', 'error');
      return;
    }
    (onAdd || addItem)(product, { size, toppings: selectedToppings, quantity: safeQuantity, unitPrice, sugar: isDrink ? sugar : null, ice: isDrink ? ice : null, note });
    push(`Đã thêm ${product.name} vào giỏ`, 'success');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={localizeProductName(product, english ? 'en' : 'vi')} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">{localizeCategoryName(product.category?.name, english ? 'en' : 'vi')}</span>
            <h2>{localizeProductName(product, english ? 'en' : 'vi')}</h2>
            {product.outOfStock && <span className="product-soldout-badge">{english ? 'Sold out' : 'Hết hàng'}</span>}
          </div>
          <button className="round" aria-label={english ? 'Close' : 'Đóng'} onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <p className="muted">{productDescription(product, english ? 'en' : 'vi')}</p>

        {product.sizes?.length > 0 && (
          <div className="option-group">
            <h4>Size</h4>
            <div className="option-list">
              {product.sizes.map((s) => (
                <button
                  key={s.label}
                  className={`option-pill${size === s.label ? ' selected' : ''}`}
                  onClick={() => setSize(s.label)}
                >
                  {s.label} {Number(s.priceDelta) > 0 ? `+${formatVnd(s.priceDelta)}` : ''}
                </button>
              ))}
            </div>
          </div>
        )}

        {isDrink && availableToppings.length > 0 && (
          <div className="option-group">
            <h4>{english ? 'Extra toppings' : 'Topping thêm'}</h4>
            <div className="option-list">
              {availableToppings.map((t) => (
                <button
                  key={t.name}
                  className={`option-pill${selectedToppings.includes(t.name) ? ' selected' : ''}`}
                  onClick={() => toggleTopping(t.name)}
                >
                  {localizeToppingName(t.name, english ? 'en' : 'vi')} +{formatVnd(t.price)}
                </button>
              ))}
            </div>
          </div>
        )}

        {isDrink && <div className="option-group">
          <h4>{english ? 'Sugar level' : 'Mức đường'}</h4>
          <div className="option-list">
            {['0%', '30%', '50%', '70%', '100%'].map((level) => <button key={level} className={`option-pill${sugar === level ? ' selected' : ''}`} onClick={() => setSugar(level)}>{level}</button>)}
          </div>
        </div>}

        {isDrink && <div className="option-group">
          <h4>{english ? 'Ice level' : 'Mức đá'}</h4>
          <div className="option-list">
            {['Không đá', 'Ít đá', 'Bình thường'].map((level) => <button key={level} className={`option-pill${ice === level ? ' selected' : ''}`} onClick={() => setIce(level)}>{localizePreference(level, english ? 'en' : 'vi')}</button>)}
          </div>
        </div>}

        <div className="option-group">
          <h4>{english ? 'Note for the café' : 'Ghi chú cho quán'} <small>{english ? '(optional)' : '(tuỳ chọn)'}</small></h4>
          <textarea className="product-note" rows="2" value={note} onChange={(event) => setNote(event.target.value)} placeholder={english ? 'E.g. serve at the table when ready...' : 'VD: tách riêng đá, giao ra bàn khi xong...'} />
        </div>

        <div className="option-group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h4 style={{ margin: 0 }}>{english ? 'Quantity' : 'Số lượng'}</h4>
          <div className="counter">
            <button aria-label={english ? 'Decrease quantity' : 'Giảm số lượng'} disabled={Number(quantity) <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
              <Minus size={13} />
            </button>
            <input
              type="number"
              aria-label={english ? 'Quantity' : 'Số lượng'}
              inputMode="numeric"
              min="1"
              max={maxQty != null ? maxQty : undefined}
              value={quantity}
              onChange={(event) => {
                const raw = event.target.value;
                if (raw === '') { setQuantity(''); return; }
                const n = parseInt(raw, 10);
                if (!Number.isFinite(n)) return;
                setQuantity(maxQty != null ? Math.min(maxQty, Math.max(1, n)) : Math.max(1, n));
              }}
              onBlur={() => { if (quantity === '' || Number(quantity) < 1) setQuantity(1); }}
            />
            <button aria-label={english ? 'Increase quantity' : 'Tăng số lượng'} disabled={maxQty != null && quantity >= maxQty} onClick={() => setQuantity((q) => (maxQty != null ? Math.min(maxQty, Number(q) + 1) : Number(q) + 1))}>
              <Plus size={13} />
            </button>
          </div>
        </div>
        {maxQty != null && (
          <p className="muted" style={{ marginTop: -8, fontSize: 12 }}>
            {maxQty === 0 ? 'Món này hiện tạm hết nguyên liệu.' : `Nguyên liệu hiện chỉ còn đủ phục vụ tối đa ${maxQty} phần cho món này.`}
          </p>
        )}

        <button className="primary" disabled={maxQty === 0} onClick={handleAdd}>
          {english ? 'Add to cart' : 'Thêm vào giỏ'} · {formatVnd(unitPrice * (quantity === '' ? 0 : Number(quantity)))}
        </button>
      </div>
    </div>
  );
}
