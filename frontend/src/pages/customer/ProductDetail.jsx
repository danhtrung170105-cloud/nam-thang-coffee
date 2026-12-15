import { ArrowLeft, Minus, Plus, X} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatVnd } from '../../lib/format';
import { productImage, fallbackProductImage } from '../../lib/productImage';
import { localizeCategoryName, localizePreference, localizeProductName, localizeToppingName, productDescription } from '../../lib/productCopy';
import { useLanguage } from '../../lib/useLanguage';
import Loading from '../../components/Loading';
import ProductModal from '../../components/ProductModal';
import AuthRequiredModal from '../../components/AuthRequiredModal';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import './product-detail.css';

export default function ProductDetail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [product, setProduct] = useState(location.state?.product || null);
  const [toppings, setToppings] = useState([]);
  const [size, setSize] = useState(null);
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [sugar, setSugar] = useState('50%');
  const [ice, setIce] = useState('Bình thường');
  const [note, setNote] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [related, setRelated] = useState([]);
  const [frequentlyBought, setFrequentlyBought] = useState([]);
  const [quickAdd, setQuickAdd] = useState(null);
  // Khách chưa đăng ký chỉ được xem chi tiết món — "Thêm vào giỏ"/"Mua ngay"/thêm nhanh
  // món liên quan đều là hành động "đặt" nên phải mời đăng ký trước.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const { addItem } = useCart();
  const { push } = useToast();
  const { user } = useAuth();
  const english = useLanguage() === 'en';

  useEffect(() => { api.get('/toppings').then(setToppings).catch(() => setToppings([])); }, []);
  useEffect(() => {
    let active = true;
    const preset = location.state?.product;
    setProduct(preset || null);
    setSize(null); setSelectedToppings([]); setSugar('50%'); setIce('Bình thường'); setNote(''); setQuantity(1);
    if (preset) return () => { active = false; };
    api.get(`/products/${id}`).then((item) => active && setProduct(item)).catch(() => active && setProduct(false));
    return () => { active = false; };
  }, [id]);
  // Gợi ý sản phẩm bằng AI THẬT (không phải chatbot): "related" dùng k-nearest-neighbor trên
  // embedding ngữ nghĩa của mô tả món (RecommendationService.similarProducts bên ai-service);
  // "frequentlyBought" dùng thuật toán đếm đồng xuất hiện trong đơn hàng thật (market-basket,
  // RecommendationService.frequentlyBoughtWith bên order-service) — hai tín hiệu khác nhau,
  // một dựa nội dung món, một dựa hành vi mua thật. Vẫn giữ lùi về lọc theo danh mục nếu
  // ai-service/order-service gián đoạn hoặc món quá mới chưa kịp đồng bộ embedding.
  useEffect(() => {
    if (!product) return;
    let active = true;
    Promise.all([
      api.get(`/ai/recommendations/similar/${product.id}`).catch(() => []),
      api.get(`/orders/products/${product.id}/frequently-bought-with`).catch(() => []),
      api.get('/products', { available: true }).catch(() => null),
    ]).then(([aiRecs, comboRecs, allProducts]) => {
      if (!active) return;
      if (!allProducts) { setRelated([]); setFrequentlyBought([]); return; }
      const byId = new Map(allProducts.map((item) => [item.id, item]));
      const aiPicks = (aiRecs || []).map((rec) => byId.get(rec.productId)).filter(Boolean);
      if (aiPicks.length > 0) {
        setRelated(aiPicks.slice(0, 4));
      } else {
        const others = allProducts.filter((item) => item.id !== product.id);
        const differentCategory = others.filter((item) => item.category?.id !== product.category?.id);
        const sameCategory = others.filter((item) => item.category?.id === product.category?.id);
        setRelated([...differentCategory, ...sameCategory].slice(0, 4));
      }
      setFrequentlyBought((comboRecs || []).map((row) => byId.get(row.productId)).filter(Boolean).slice(0, 4));
    });
    return () => { active = false; };
  }, [product]);

  const availableToppings = toppings.filter((item) => item.available);
  const isDrink = !/bánh|ăn nhẹ/i.test(product?.category?.name || '');
  const activeSize = size || product?.sizes?.find((item) => item.isDefault)?.label || product?.sizes?.[0]?.label || null;
  const unitPrice = useMemo(() => {
    if (!product) return 0;
    const sizeDelta = Number(product.sizes?.find((item) => item.label === activeSize)?.priceDelta || 0);
    const toppingsTotal = selectedToppings.reduce((sum, name) => sum + Number(availableToppings.find((item) => item.name === name)?.price || 0), 0);
    return Number(product.basePrice) + sizeDelta + toppingsTotal;
  }, [product, activeSize, selectedToppings, availableToppings]);

  if (product === null) return <Loading />;
  if (!product) return <div className="product-not-found"><h2>{english ? 'This item is unavailable' : 'Không tìm thấy món này'}</h2><button className="btn dark" onClick={() => navigate('/menu')}>{english ? 'Back to menu' : 'Quay lại thực đơn'}</button></div>;
  const safeQuantity = quantity === '' || Number(quantity) < 1 ? 1 : Number(quantity);
  const soldOut = !product.available || product.outOfStock;
  const addToCart = () => { if (!user) { setShowAuthPrompt(true); return; } if (safeQuantity !== quantity) setQuantity(safeQuantity); addItem(product, { size: activeSize, toppings: selectedToppings, quantity: safeQuantity, unitPrice, sugar: isDrink ? sugar : null, ice: isDrink ? ice : null, note }); push(`Đã thêm ${product.name} vào giỏ`, 'success'); };
  const buyNow = () => { if (!user) { setShowAuthPrompt(true); return; } if (safeQuantity !== quantity) setQuantity(safeQuantity); addItem(product, { size: activeSize, toppings: selectedToppings, quantity: safeQuantity, unitPrice, sugar: isDrink ? sugar : null, ice: isDrink ? ice : null, note }); navigate('/gio-hang'); };
  const requestQuickAdd = (item) => { if (!user) { setShowAuthPrompt(true); return; } setQuickAdd(item); };

  const displayName = localizeProductName(product, english ? 'en' : 'vi');
  const itemName = (item) => localizeProductName(item, english ? 'en' : 'vi');
  return <div className="product-detail">
    <button className="detail-back" onClick={() => navigate(-1)}><ArrowLeft size={17} /> {english ? 'Back to menu' : 'Quay lại thực đơn'}</button>
    <section className="detail-card">
      <div className="detail-image"><img src={productImage(product)} alt={product.name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} /></div>
      <div className="detail-content">
        <span className="eyebrow">{localizeCategoryName(product.category?.name, english ? 'en' : 'vi') || (english ? 'NĂM THÁNG MENU' : 'THỰC ĐƠN NĂM THÁNG')}</span>
        <h1>{displayName}</h1>
        <div className="detail-meta"><span>{english ? 'Availability' : 'Tình trạng'}: <b className={soldOut ? 'soldout' : ''}>{soldOut ? (english ? 'Sold out' : 'Hết hàng') : (english ? 'Available' : 'Còn hàng')}</b></span><i /> <span>{english ? 'Item code' : 'Mã món'}: NT{String(product.id).padStart(3, '0')}</span></div>
        <p className="detail-description">{productDescription(product, english ? 'en' : 'vi')}</p>
        <b className="detail-price">{formatVnd(product.basePrice)}</b>
        <div className="detail-options">
          {product.sizes?.length > 0 && <div className="option-group"><h4>{english ? 'Size' : 'Size'}</h4><div className="option-list">{product.sizes.map((item) => <button key={item.label} className={`option-pill${activeSize === item.label ? ' selected' : ''}`} onClick={() => setSize(item.label)}>{item.label} {Number(item.priceDelta) > 0 ? `+${formatVnd(item.priceDelta)}` : ''}</button>)}</div></div>}
          {isDrink && availableToppings.length > 0 && <div className="option-group"><h4>{english ? 'Extra toppings' : 'Topping thêm'}</h4><div className="option-list">{availableToppings.map((item) => <button key={item.name} className={`option-pill${selectedToppings.includes(item.name) ? ' selected' : ''}`} onClick={() => setSelectedToppings((current) => current.includes(item.name) ? current.filter((name) => name !== item.name) : [...current, item.name])}>{localizeToppingName(item.name, english ? 'en' : 'vi')} +{formatVnd(item.price)}</button>)}</div></div>}
          {isDrink && <><div className="option-group"><h4>{english ? 'Sugar level' : 'Mức đường'}</h4><div className="option-list">{['0%', '30%', '50%', '70%', '100%'].map((item) => <button key={item} className={`option-pill${sugar === item ? ' selected' : ''}`} onClick={() => setSugar(item)}>{item}</button>)}</div></div><div className="option-group"><h4>{english ? 'Ice level' : 'Mức đá'}</h4><div className="option-list">{['Không đá', 'Ít đá', 'Bình thường'].map((item) => <button key={item} className={`option-pill${ice === item ? ' selected' : ''}`} onClick={() => setIce(item)}>{localizePreference(item, english ? 'en' : 'vi')}</button>)}</div></div></>}
          <div className="option-group"><h4>{english ? 'Note for the café' : 'Ghi chú cho quán'} <small>{english ? '(optional)' : '(tuỳ chọn)'}</small></h4><span className="clearable-wrap clearable-wrap-top"><textarea className="product-note" rows="2" value={note} onChange={(event) => setNote(event.target.value)} placeholder={english ? 'E.g. serve at the table when ready...' : 'VD: tách riêng đá, giao ra bàn khi xong...'} />{note && (
  <button type="button" className="input-clear-btn" onClick={() => setNote('')} aria-label="Xóa ghi chú" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span></div>
          <div className="detail-quantity"><h4>{english ? 'Quantity' : 'Số lượng'}</h4><div className="counter"><button disabled={Number(quantity) <= 1} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus size={13} /></button><input type="number" inputMode="numeric" min="1" value={quantity} onChange={(event) => { const raw = event.target.value; if (raw === '') { setQuantity(''); return; } const n = parseInt(raw, 10); if (!Number.isFinite(n)) return; setQuantity(Math.max(1, n)); }} onBlur={() => { if (quantity === '' || Number(quantity) < 1) setQuantity(1); }} /><button onClick={() => setQuantity((current) => Number(current) + 1)}><Plus size={13} /></button></div></div>
        </div>
        <div className="detail-purchase-actions">
          <button className="primary detail-add" disabled={soldOut} onClick={addToCart}>{english ? 'Add to cart' : 'Thêm vào giỏ hàng'} · {formatVnd(unitPrice * safeQuantity)}</button>
          <button className="detail-buy-now" disabled={soldOut} onClick={buyNow}>{english ? 'Buy now' : 'Mua ngay'}</button>
        </div>
      </div>
    </section>
    {related.length > 0 && <section className="related-products"><div><span className="eyebrow">{english ? 'PICKED FOR YOU' : 'GỢI Ý CHO BẠN'}</span><h2>{english ? 'You may also like' : 'Có thể bạn sẽ thích'}</h2></div><div className="related-grid">{related.map((item) => <article className="related-card" key={item.id} role="button" tabIndex={0} onClick={() => navigate(`/menu/${item.id}`, { state: { product: item } })} onKeyDown={(event) => { if (event.key === 'Enter') navigate(`/menu/${item.id}`, { state: { product: item } }); }}><div className="related-photo"><img src={productImage(item)} alt={itemName(item)} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} /><button className="related-add" aria-label={english ? `Add ${itemName(item)} to cart` : `Thêm ${item.name} vào giỏ`} onClick={(event) => { event.stopPropagation(); requestQuickAdd(item); }}><Plus size={18} /></button></div><span>{localizeCategoryName(item.category?.name, english ? 'en' : 'vi') || (english ? 'Menu' : 'Thực đơn')}</span><b>{itemName(item)}</b><small>{formatVnd(item.basePrice)}</small><em>{english ? 'View details →' : 'Xem chi tiết →'}</em></article>)}</div></section>}
    {frequentlyBought.length > 0 && <section className="related-products frequently-bought"><div><span className="eyebrow">DỮ LIỆU ĐƠN HÀNG THẬT</span><h2>Khách mua món này cũng hay chọn thêm</h2></div><div className="related-grid">{frequentlyBought.map((item) => <article className="related-card" key={item.id} role="button" tabIndex={0} onClick={() => navigate(`/menu/${item.id}`, { state: { product: item } })} onKeyDown={(event) => { if (event.key === 'Enter') navigate(`/menu/${item.id}`, { state: { product: item } }); }}><div className="related-photo"><img src={productImage(item)} alt={item.name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} /><button className="related-add" aria-label={`Thêm ${item.name} vào giỏ`} onClick={(event) => { event.stopPropagation(); requestQuickAdd(item); }}><Plus size={18} /></button></div><span>{item.category?.name || 'Thực đơn'}</span><b>{item.name}</b><small>{formatVnd(item.basePrice)}</small><em>Xem chi tiết →</em></article>)}</div></section>}
    {quickAdd && <ProductModal product={quickAdd} toppings={availableToppings} onClose={() => setQuickAdd(null)} />}
    {showAuthPrompt && <AuthRequiredModal returnTo={`/menu/${id}`} onClose={() => setShowAuthPrompt(false)} />}
  </div>;
}
