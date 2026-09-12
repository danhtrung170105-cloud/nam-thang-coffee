import { Plus } from 'lucide-react';
import { formatVnd } from '../lib/format';
import { productImage, fallbackProductImage } from '../lib/productImage';
import { productDescription } from '../lib/productCopy';

export default function ProductCard({ product, onView, onAdd }) {
  return (
    <article
      className={`product${product.available ? '' : ' unavailable'}`}
      onClick={() => product.available && onView(product)}
      role="button"
      tabIndex={product.available ? 0 : -1}
      onKeyDown={(event) => event.key === 'Enter' && product.available && onView(product)}
    >
      <div className="product-img">
        <img src={productImage(product)} alt={product.name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackProductImage; }} />
      </div>
      <div className="product-info">
        <span>{product.category?.name || 'Món'}</span>
        <h3>{product.name}</h3>
        <p>{product.available ? productDescription(product) : 'Tạm hết hàng'}</p>
        <b>{formatVnd(product.basePrice)}</b>
      </div>
      <button className="round" onClick={(event) => { event.stopPropagation(); onAdd(product); }} aria-label={`Thêm ${product.name} vào giỏ`}>
        <Plus size={15} />
      </button>
    </article>
  );
}
