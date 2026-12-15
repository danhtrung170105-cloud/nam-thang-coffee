import { Plus } from 'lucide-react';
import { formatVnd } from '../lib/format';
import { productImage, fallbackProductImage } from '../lib/productImage';
import { localizeCategoryName, localizeProductName, productDescription } from '../lib/productCopy';
import { useLanguage } from '../lib/useLanguage';

export default function ProductCard({ product, onView, onAdd }) {
  const language = useLanguage();
  const english = language === 'en';
  const name = localizeProductName(product, language);
  // MỚI: món hết nguyên liệu (outOfStock, tự động phát hiện theo tồn kho) giờ vẫn nằm
  // trong thực đơn/kết quả tìm kiếm thay vì bị ẩn hẳn như trước — chỉ khoá xem/đặt và
  // hiện nhãn đỏ "Hết hàng" để khách vẫn biết quán có bán món này. Gộp chung điều kiện
  // với product.available (nhân viên tắt tay) vì cả hai đều nghĩa là không đặt được lúc này.
  const soldOut = !product.available || product.outOfStock;
  return (
    <article
      className={`product${soldOut ? ' soldout' : ''}`}
      onClick={() => !soldOut && onView(product)}
      role="button"
      tabIndex={soldOut ? -1 : 0}
      onKeyDown={(event) => event.key === 'Enter' && !soldOut && onView(product)}
    >
      <div className="product-img">
        <img src={productImage(product)} alt={name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} />
      </div>
      <div className="product-info">
        <span>{localizeCategoryName(product.category?.name, language) || (english ? 'Menu' : 'Món')}</span>
        {soldOut && <span className="product-soldout-badge">{english ? 'Sold out' : 'Hết hàng'}</span>}
        <h3>{name}</h3>
        <p>{productDescription(product, language)}</p>
        <b>{formatVnd(product.basePrice)}</b>
      </div>
      <button className="round" disabled={soldOut} onClick={(event) => { event.stopPropagation(); if (!soldOut) onAdd(product); }} aria-label={english ? `Add ${name} to cart` : `Thêm ${name} vào giỏ`}>
        <Plus size={15} />
      </button>
    </article>
  );
}
