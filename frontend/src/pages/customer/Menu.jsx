import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, MapPin, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import ProductCard from '../../components/ProductCard';
import ProductModal from '../../components/ProductModal';
import AuthRequiredModal from '../../components/AuthRequiredModal';
import Loading from '../../components/Loading';
import OrderFlowSteps from '../../components/OrderFlowSteps';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../lib/useLanguage';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { TABLE_STATUS_LABEL } from '../../lib/format';
import { localizeCategoryName } from '../../lib/productCopy';
import '../../components/order-flow-steps.css';
import './menu-modern.css';

const ACTIVE_DINE_IN_ORDER_STATUSES = new Set(['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);
const normalizeTableCode = (value) => {
  const digits = String(value || '').match(/\d+/)?.[0];
  return digits ? `T${digits.padStart(2, '0')}` : null;
};
const isBrewingOrder = (order) => order?.status === 'PREPARING'
  || (order?.items || []).some((item) => item.itemStatus === 'PREPARING');

export default function Menu() {
  const english = useLanguage() === 'en';
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') || '';
  const navigate = useNavigate();
  const { tableCode, setTableCode, setFulfillment } = useCart();
  const { user } = useAuth();
  const { push } = useToast();

  // Thực đơn chỉ lấy từ catalog-service. Không hiển thị món mẫu khi API chưa phản hồi,
  // để tên món, giá và tình trạng còn hàng luôn là dữ liệu thật.
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [toppings, setToppings] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  // Gợi ý cá nhân hóa bằng AI thật (mean-pooling embedding các món khách đã mua rồi tìm món gần nhất khách CHƯA mua — xem RecommendationService bên ai-service), chỉ hiện khi khách đã đăng nhập và có lịch sử mua.
  const [forYou, setForYou] = useState([]);
  const [openProduct, setOpenProduct] = useState(null);
  // Khách chưa đăng ký chỉ được XEM thực đơn — bấm "đặt" (thêm vào giỏ) mới hiện lời mời
  // đăng ký/đăng nhập, không chặn việc lướt xem món.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const requestAdd = (product) => {
    if (!user) { setShowAuthPrompt(true); return; }
    setOpenProduct(product);
  };
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [tablePickerLoading, setTablePickerLoading] = useState(false);
  // Lưu đúng id bàn đang được gửi yêu cầu, để chỉ ô khách vừa bấm hiển thị loading.
  const [switchingTableId, setSwitchingTableId] = useState(null);
  const tableContextVersion = useRef(0);
  const explicitlyChosenTable = useRef(null);
  const [tablesForPicker, setTablesForPicker] = useState([]);
  // MỚI: Quản lý sửa món/danh mục/topping ở nơi khác thì trang này tự tải lại, không cần F5 —
  // xem CatalogEventsProducer (catalog-service) + CatalogInventoryFanoutConsumer (realtime-service).
  const [catalogVersion, setCatalogVersion] = useState(0);
  useRealtime('/topic/catalog', () => setCatalogVersion((v) => v + 1));

  useEffect(() => {
    const tableFromUrl = searchParams.get('table');
    if (tableFromUrl) {
      explicitlyChosenTable.current = tableFromUrl;
      setTableCode(tableFromUrl);
      // Vào menu kèm ?table=... (nhân viên tạo đơn hộ khách tại bàn, hoặc link chia sẻ) luôn là
      // đơn uống tại quán — ép về DINE_IN phòng khi thiết bị này vừa dùng đặt mang về/giao hàng.
      setFulfillment({ orderType: 'DINE_IN' });
    }
  }, [searchParams, setTableCode, setFulfillment]);

  // Trang Thực đơn dùng đúng nguồn dữ liệu động với trang Đặt bàn. Không tin vào mã
  // cũ trong localStorage vì khách có thể đăng nhập ở thiết bị khác hoặc vừa đổi bàn.
  useEffect(() => {
    if (!user?.id) return undefined;
    const storageKey = `namthang.reservation.${user.id}`;
    let active = true;
    const requestVersion = ++tableContextVersion.current;

    // Một mã bàn chỉ được giữ khi nó còn có lịch hẹn hiệu lực hoặc đúng đơn tại quán đang
    // mở. Nhờ vậy hủy T03 không để T03 kẹt lại trên Thực đơn/giỏ hàng.
    const syncTableContext = async () => {
      const [reservationResult, ordersResult] = await Promise.allSettled([
        api.get('/reservations/mine/active'),
        api.get('/orders/mine'),
      ]);
      if (!active || requestVersion !== tableContextVersion.current) return;

      let reservation = reservationResult.status === 'fulfilled' ? reservationResult.value : null;
      if (!reservation && reservationResult.status === 'rejected') {
        const reservationCode = localStorage.getItem(storageKey);
        if (reservationCode) {
          try {
            reservation = await api.get(`/reservations/${encodeURIComponent(reservationCode)}`);
          } catch {
            localStorage.removeItem(storageKey);
          }
        }
      }
      if (!active || requestVersion !== tableContextVersion.current) return;

      const activeReservation = reservation && ['USING', 'CHECKED_IN'].includes(reservation.status)
        ? reservation
        : null;
      if (activeReservation) {
        const reservedTableCode = activeReservation.tableCode || activeReservation.tableName?.match(/T\d+/i)?.[0]?.toUpperCase();
        if (reservedTableCode) {
          setTableCode(reservedTableCode);
          setFulfillment({ orderType: 'DINE_IN' });
        }
        return;
      }

      const currentCode = normalizeTableCode(tableCode);
      const currentDineInOrder = ordersResult.status === 'fulfilled' && (ordersResult.value || []).find((order) =>
        order.orderType === 'DINE_IN' &&
        ACTIVE_DINE_IN_ORDER_STATUSES.has(order.status) &&
        normalizeTableCode(order.table?.code || order.table?.name) === currentCode
      );
      if (!currentDineInOrder && explicitlyChosenTable.current !== tableCode) setTableCode(null);
    };
    syncTableContext();
    return () => { active = false; };
  }, [setFulfillment, setTableCode, tableCode, user?.id]);

  useEffect(() => {
    let active = true;
    api.get('/categories').then((items) => active && setCategories(Array.isArray(items) ? items : [])).catch(() => active && setCategories([]));
    api.get('/toppings').then((items) => active && setToppings(Array.isArray(items) ? items : [])).catch(() => active && setToppings([]));
    return () => { active = false; };
  }, [catalogVersion]);

  useEffect(() => {
    if (!user) { setForYou([]); return; }
    let active = true;
    Promise.all([
      api.get('/ai/recommendations/for-me').catch(() => []),
      api.get('/products', { available: true }).catch(() => []),
    ]).then(([recs, allProducts]) => {
      if (!active) return;
      const byId = new Map((allProducts || []).map((item) => [item.id, item]));
      setForYou((recs || []).map((rec) => byId.get(rec.productId)).filter(Boolean).slice(0, 4));
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    api.get('/products', { categoryId: activeCategory || undefined, q: searchQuery || undefined, available: true })
      .then((items) => active && Array.isArray(items) && setProducts(items))
      .catch(() => active && setProducts([]));
    return () => { active = false; };
  }, [activeCategory, searchQuery, catalogVersion]);

  const loadTablesForPicker = async () => {
    setTablePickerLoading(true);
    try {
      const list = await api.get('/tables/available');
      setTablesForPicker(Array.isArray(list) ? list : []);
    } catch (error) {
      setTablesForPicker([]);
      push(error.message || 'Không thể tải danh sách bàn', 'error');
    } finally {
      setTablePickerLoading(false);
    }
  };

  const openTablePicker = async () => {
    // Đừng mở form chọn bàn nếu pha chế đã nhận món. Kiểm tra lại tại thời điểm bấm
    // để không dùng dữ liệu cũ khi barista vừa chuyển món sang PREPARING.
    if (user?.id && tableCode) {
      try {
        const orders = await api.get('/orders/mine');
        const currentCode = normalizeTableCode(tableCode);
        const activeOrder = (orders || []).find((order) =>
          order.orderType === 'DINE_IN'
          && ACTIVE_DINE_IN_ORDER_STATUSES.has(order.status)
          && normalizeTableCode(order.table?.code || order.table?.name) === currentCode
        );
        if (isBrewingOrder(activeOrder)) {
          push('Đơn đã được xác nhận pha chế. Vui lòng báo nhân viên hỗ trợ đổi vị trí để tránh giao nhầm món.', 'error');
          return;
        }
      } catch {
        // API đổi bàn phía server vẫn kiểm tra lại; lỗi kiểm tra trước không được chặn
        // khách mở hộp chọn khi mạng đang chập chờn.
      }
    }
    setTablePickerOpen(true);
    await loadTablesForPicker();
  };

  // Bàn được thu ngân giữ/dọn hoặc có khách chuyển trạng thái ngay lập tức. Nếu hộp
  // đổi bàn đang mở, cập nhật trực tiếp để khách không chọn nhầm bàn vừa có người ngồi.
  useRealtime('/topic/tables', () => {
    if (tablePickerOpen) loadTablesForPicker();
  });

  const changeTable = async (table) => {
    if (switchingTableId || table.status !== 'AVAILABLE' || table.code === tableCode) return;
    setSwitchingTableId(table.id);
    // Hủy hiệu lực mọi request nền đang giữ ảnh chụp cũ của lịch đặt (ví dụ T03).
    tableContextVersion.current += 1;
    try {
      // Nếu khách có lịch hẹn đang hiệu lực, “Đổi bàn” tại thực đơn cũng là đổi vị trí
      // của lịch đó. Không chỉ thay mã trong giỏ, tránh T08 ở thực đơn nhưng T03 ở đặt bàn.
      const reservation = await api.get('/reservations/mine/active').catch(() => null);
      if (reservation && ['USING', 'CHECKED_IN'].includes(reservation.status)) {
        const updatedReservation = reservation.status === 'USING'
          ? await api.post(`/reservations/${reservation.code}/move-table`, undefined, { tableId: table.id })
          : reservation.canModify
            ? await api.patch(`/reservations/${reservation.code}`, {
              tableId: table.id,
              name: reservation.name,
              phone: reservation.phone,
              date: reservation.date,
              time: reservation.time,
              durationHours: reservation.durationHours,
              guests: reservation.guests,
              note: reservation.note || '',
              currentTableCode: tableCode || null,
            })
            : (() => { throw new Error('Lịch đặt này đã được quán xử lý, vui lòng nhờ nhân viên hỗ trợ đổi bàn.'); })();
        if (normalizeTableCode(updatedReservation?.tableCode || updatedReservation?.tableName) !== normalizeTableCode(table.code)) {
          throw new Error('Quán chưa xác nhận được bàn mới. Vui lòng thử lại.');
        }
      }
      explicitlyChosenTable.current = table.code;
      setTableCode(table.code);
      setFulfillment({ orderType: 'DINE_IN' });
      setTablePickerOpen(false);
      push(reservation && ['USING', 'CHECKED_IN'].includes(reservation.status) ? `Đã chuyển phiên dùng bàn sang ${table.name}` : `Đã chọn ${table.name} để gọi món`, 'success');
    } catch (error) {
      push(error.message || 'Không thể đổi bàn', 'error');
    } finally {
      setSwitchingTableId(null);
    }
  };

  return (
    <div className="menu-page">
      <OrderFlowSteps current="menu" />
      {tableCode && (
        <div className="row" style={{ background: '#fff', borderRadius: 12, border: '1px solid var(--line)', padding: '12px 16px', marginBottom: 18 }}>
          <div className="grow">
            <b>{english ? `Ordering for Table ${tableCode}` : `Đang gọi món cho Bàn ${tableCode}`}</b>
            <small>{english ? 'Items will be added to this table’s order.' : 'Món sẽ được thêm vào đơn của bàn này.'}</small>
          </div>
          <button className="btn" onClick={openTablePicker}>
            {english ? 'Change table' : 'Đổi bàn'}
          </button>
        </div>
      )}

      <div className="menu-layout">
        <div>
          {forYou.length > 0 && !searchQuery && activeCategory === null && (
            <section className="menu-recommendations" aria-label={english ? 'Picked for you' : 'Dành cho bạn'}>
              <div className="section-head">
                <div><h2>{english ? 'Picked for you' : 'Dành cho bạn'}</h2></div>
              </div>
              <div className="products">
                {forYou.map((p) => (
                  <ProductCard key={`fy-${p.id}`} product={p} onView={(product) => navigate(`/menu/${product.id}`, { state: { product } })} onAdd={requestAdd} />
                ))}
              </div>
            </section>
          )}

          <div className="section-head menu-catalog-heading">
            <div><h2>{english ? 'Menu' : 'Thực đơn'}</h2>{searchQuery && <small className="menu-search-result">{english ? `Results for “${searchQuery}”` : `Kết quả cho “${searchQuery}”`}</small>}</div>
          </div>

          <div className="chips">
            <button className={activeCategory === null ? 'selected' : ''} aria-pressed={activeCategory === null} onClick={() => setActiveCategory(null)}>
              {english ? 'All' : 'Tất cả'}
            </button>
            {categories.map((c) => (
              <button key={c.id} className={activeCategory === c.id ? 'selected' : ''} aria-pressed={activeCategory === c.id} onClick={() => setActiveCategory(c.id)}>
                {localizeCategoryName(c.name, english ? 'en' : 'vi')}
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
                <ProductCard key={p.id} product={p} onView={(product) => navigate(`/menu/${product.id}`, { state: { product } })} onAdd={requestAdd} />
              ))}
            </div>
          )}
        </div>

        <aside className="menu-sidebar">
          <section className="menu-note"><img src="https://images.unsplash.com/photo-1511081692775-05d0f180a065?auto=format&fit=crop&w=1000&q=86" alt={english ? 'Năm Tháng Coffee space' : 'Không gian Năm Tháng Coffee'} /><div><span>{english ? 'A LITTLE NĂM THÁNG CORNER' : 'GÓC NHỎ NĂM THÁNG'}</span><h3>{english ? 'Wishing you a gentle day.' : 'Chúc bạn một ngày thật dịu dàng.'}</h3><p>{english ? 'A drink you love, a seat that feels right, and enough time for unhurried conversations.' : 'Một món bạn thích, một chỗ ngồi vừa ý và đủ thời gian cho những cuộc trò chuyện không vội.'}</p><small>{english ? 'Stay with us a little longer.' : 'Hẹn gặp bạn ở lại thêm một chút nhé.'}</small></div></section>
        </aside>
      </div>

      {openProduct && <ProductModal product={openProduct} toppings={toppings} onClose={() => setOpenProduct(null)} />}
      {showAuthPrompt && <AuthRequiredModal returnTo={`/menu${searchParams.toString() ? `?${searchParams.toString()}` : ''}`} onClose={() => setShowAuthPrompt(false)} />}
      {tablePickerOpen && (
        <div className="modal-backdrop" onMouseDown={() => setTablePickerOpen(false)}>
          <section className="menu-table-picker" role="dialog" aria-modal="true" aria-labelledby="change-table-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="menu-table-picker-heading"><div><span><MapPin size={16} /> ĐỔI BÀN</span><h2 id="change-table-title">Chọn bàn mới</h2><p>Chỉ các bàn đang trống mới có thể nhận phiên gọi món này.</p></div><button type="button" onClick={() => setTablePickerOpen(false)} aria-label="Đóng"><X size={18} /></button></div>
            {tablePickerLoading ? <Loading label="Đang cập nhật trạng thái bàn…" /> : <div className="menu-table-grid">
              {tablesForPicker.map((table) => {
                const current = table.code === tableCode;
                const available = table.status === 'AVAILABLE';
                const isSwitching = switchingTableId === table.id;
                return <button type="button" key={table.id} className={`${current ? 'current ' : ''}${!available && !current ? 'unavailable' : ''}`} disabled={Boolean(switchingTableId) || current || !available} onClick={() => changeTable(table)}>
                  <b>{table.name}</b><small>Tầng {table.floor || 1} · {table.capacity} chỗ</small><span>{current ? <><Check size={14} /> Bàn hiện tại</> : isSwitching ? 'Đang chuyển…' : available ? 'Chuyển sang bàn này' : TABLE_STATUS_LABEL[table.status] || 'Đã có khách'}</span>
                </button>;
              })}
            </div>}
            {!tablePickerLoading && tablesForPicker.filter((table) => table.status === 'AVAILABLE' && table.code !== tableCode).length === 0 && <p className="empty">Hiện chưa có bàn trống khác. Vui lòng gọi nhân viên hỗ trợ.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
