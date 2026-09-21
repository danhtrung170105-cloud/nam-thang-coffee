import { Plus } from 'lucide-react';
import { formatVnd } from '../lib/format';
import { productImage, fallbackProductImage } from '../lib/productImage';
import { productDescription } from '../lib/productCopy';

export default function ProductCard({ product, onView, onAdd }) {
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
        <img src={productImage(product)} alt={product.name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} />
      </div>
      <div className="product-info">
        <span>{product.category?.name || 'Món'}</span>
        {soldOut && <span className="product-soldout-badge">Hết hàng</span>}
        <h3>{product.name}</h3>
        <p>{productDescription(product)}</p>
        <b>{formatVnd(product.basePrice)}</b>
      </div>
      <button className="round" disabled={soldOut} onClick={(event) => { event.stopPropagation(); if (!soldOut) onAdd(product); }} aria-label={`Thêm ${product.name} vào giỏ`}>
        <Plus size={15} />
      </button>
    </article>
  );
}
