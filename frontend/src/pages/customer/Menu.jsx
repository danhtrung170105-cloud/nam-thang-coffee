import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import ProductCard from '../../components/ProductCard';
import ProductModal from '../../components/ProductModal';
import Loading from '../../components/Loading';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../lib/useLanguage';
import { DEMO_CATEGORIES, DEMO_TOPPINGS, demoProducts } from '../../lib/demoCatalog';
import './menu-modern.css';

const wait = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));
const retry = async (request, attempts = 3) => {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try { return await request(); } catch (error) { lastError = error; if (attempt < attempts - 1) await wait(900); }
  }
  throw lastError;
};

export default function Menu() {
  const english = useLanguage() === 'en';
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') || '';
  const navigate = useNavigate();
  const { tableCode, setTableCode, setFulfillment } = useCart();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState(null);
  const [toppings, setToppings] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [openProduct, setOpenProduct] = useState(null);
  // MỚI: Quản lý sửa món/danh mục/topping ở nơi khác thì trang này tự tải lại, không cần F5 —
  // xem CatalogEventsProducer (catalog-service) + CatalogInventoryFanoutConsumer (realtime-service).
  const [catalogVersion, setCatalogVersion] = useState(0);
  useRealtime('/topic/catalog', () => setCatalogVersion((v) => v + 1));

  useEffect(() => {
    const tableFromUrl = searchParams.get('table');
    if (tableFromUrl) {
      setTableCode(tableFromUrl);
      // Vào menu kèm ?table=... (nhân viên tạo đơn hộ khách tại bàn, hoặc link chia sẻ) luôn là
      // đơn uống tại quán — ép về DINE_IN phòng khi thiết bị này vừa dùng đặt mang về/giao hàng.
      setFulfillment({ orderType: 'DINE_IN' });
    }
  }, [searchParams, setTableCode, setFulfillment]);

  useEffect(() => {
    let active = true;
    retry(() => api.get('/categories')).then((items) => active && setCategories(items)).catch(() => active && setCategories(DEMO_CATEGORIES));
    retry(() => api.get('/toppings')).then((items) => active && setToppings(items)).catch(() => active && setToppings(DEMO_TOPPINGS));
    return () => { active = false; };
  }, [catalogVersion]);

  useEffect(() => {
    let active = true;
    setProducts(null);
    retry(() => api.get('/products', { categoryId: activeCategory || undefined, q: searchQuery || undefined, available: true }))
      .then((items) => active && setProducts(items))
      .catch(() => active && setProducts(demoProducts({ categoryId: activeCategory, q: searchQuery })));
    return () => { active = false; };
  }, [activeCategory, searchQuery, catalogVersion]);

  return (
    <div className="menu-page">
      {tableCode && (
        <div className="row" style={{ background: '#fff', borderRadius: 12, border: '1px solid var(--line)', padding: '12px 16px', marginBottom: 18 }}>
          <div className="grow">
            <b>{english ? `Ordering for Table ${tableCode}` : `Đang gọi món cho Bàn ${tableCode}`}</b>
            <small>{english ? 'Items will be added to this table’s order.' : 'Món sẽ được thêm vào đơn của bàn này.'}</small>
          </div>
          <button className="btn" onClick={() => setTableCode(null)}>
            {english ? 'Change table' : 'Đổi bàn'}
          </button>
        </div>
      )}

      <div className="menu-layout">
        <div>
          <div className="section-head">
            <div><h2>{english ? 'Menu' : 'Thực đơn'}</h2>{searchQuery && <small className="menu-search-result">{english ? `Results for “${searchQuery}”` : `Kết quả cho “${searchQuery}”`}</small>}</div>
          </div>

          <div className="chips">
            <button className={activeCategory === null ? 'selected' : ''} onClick={() => setActiveCategory(null)}>
              {english ? 'All' : 'Tất cả'}
            </button>
            {categories.map((c) => (
              <button key={c.id} className={activeCategory === c.id ? 'selected' : ''} onClick={() => setActiveCategory(c.id)}>
                {c.name}
              </button>
            ))}
          </div>

          {products === null ? (
            <Loading />
          ) : products.length === 0 ? (
            <p className="empty">{english ? 'No matching drinks found.' : 'Không tìm thấy món phù hợp.'}</p>
          ) : (
            <div className="products">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} onView={(product) => navigate(`/menu/${product.id}`, { state: { product } })} onAdd={setOpenProduct} />
              ))}
            </div>
          )}
        </div>

        <aside className="menu-sidebar">
          <section className="menu-note"><img src="https://images.unsplash.com/photo-1511081692775-05d0f180a065?auto=format&fit=crop&w=1000&q=86" alt={english ? 'Năm Tháng Coffee space' : 'Không gian Năm Tháng Coffee'} /><div><span>{english ? 'A LITTLE NĂM THÁNG CORNER' : 'GÓC NHỎ NĂM THÁNG'}</span><h3>{english ? 'Wishing you a gentle day.' : 'Chúc bạn một ngày thật dịu dàng.'}</h3><p>{english ? 'A drink you love, a seat that feels right, and enough time for unhurried conversations.' : 'Một món bạn thích, một chỗ ngồi vừa ý và đủ thời gian cho những cuộc trò chuyện không vội.'}</p><small>{english ? 'Stay with us a little longer.' : 'Hẹn gặp bạn ở lại thêm một chút nhé.'}</small></div></section>
        </aside>
      </div>

      {openProduct && <ProductModal product={openProduct} toppings={toppings} onClose={() => setOpenProduct(null)} />}
    </div>
  );
}
