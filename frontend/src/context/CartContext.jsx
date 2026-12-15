import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);
const STORAGE_KEY = 'namthang.cart';
const TABLE_KEY = 'namthang.table';
const FULFILLMENT_KEY = 'namthang.fulfillment';
const GUEST_CART_SCHEMA_KEY = 'namthang.guest-cart-schema';
const GUEST_CART_SCHEMA = '3';
const LEGACY_DEMO_PRODUCT_IDS = new Set([1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009]);
const LEGACY_SIZE_MIGRATIONS = { 1001: null, 1002: 'S', 1003: 'S', 1004: 'S', 1005: 'S', 1006: null, 1007: null, 1008: null, 1009: null };

function loadInitial(key, fallback, storage = localStorage) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function storageKey(base, userId) {
  return `${base}.${userId ? `user-${userId}` : 'guest'}`;
}

// Các bản web cũ từng lưu menu dự phòng với mã 1001–1009. Những mã này không
// tồn tại trong Catalog thật (mã 1–9). Chuyển chúng sang mã thật để khách không mất giỏ
// hàng; đồng thời chuẩn hoá size cũ để Order Service chấp nhận được.
function validCartItems(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const oldId = Number(item?.productId);
    if (!LEGACY_DEMO_PRODUCT_IDS.has(oldId)) return item;
    const productId = oldId - 1000;
    const size = LEGACY_SIZE_MIGRATIONS[oldId];
    return { ...item, productId, size, key: itemKey(productId, size, item.toppings, item.sugar, item.ice, item.note) };
  });
}

function itemKey(productId, size, toppings, sugar, ice, note) {
  return `${productId}::${size || ''}::${(toppings || []).slice().sort().join(',')}::${sugar || ''}::${ice || ''}::${note || ''}`;
}

export function CartProvider({ children }) {
  const { user, loading } = useAuth();
  const userId = user?.id || null;
  const cartKey = storageKey(STORAGE_KEY, userId);
  const tableKey = storageKey(TABLE_KEY, userId);
  const fulfillmentKey = storageKey(FULFILLMENT_KEY, userId);
  // Giỏ của khách chưa đăng nhập chỉ có hiệu lực trong tab hiện tại. Không dùng
  // localStorage cho khách ẩn danh vì người mở web sau trên cùng máy sẽ thấy món
  // của người trước đó như một "giỏ hàng mặc định".
  const checkoutStorage = userId ? localStorage : sessionStorage;
  const [items, setItems] = useState([]);
  const [tableCode, setTableCode] = useState(null);
  const [fulfillment, setFulfillmentState] = useState(() =>
    ({ orderType: 'DINE_IN', customerName: '', customerPhone: '', deliveryAddress: '' })
  );
  const [hydratedKey, setHydratedKey] = useState(null);

  // Tách toàn bộ trạng thái checkout theo tài khoản. Khi login/logout/chuyển tài
  // khoản, không bao giờ tái dùng giỏ của người vừa đăng nhập trước đó trên máy này.
  useEffect(() => {
    if (loading) return;
    setHydratedKey(null);
    let savedCart;
    if (!userId) {
      // Các bản cũ lưu giỏ khách ẩn danh trong localStorage. Dọn dữ liệu đó một
      // lần khi nâng cấp; từ đây giỏ khách được lưu theo session của tab.
      if (localStorage.getItem(GUEST_CART_SCHEMA_KEY) !== GUEST_CART_SCHEMA) {
        localStorage.removeItem(cartKey);
        localStorage.removeItem(tableKey);
        localStorage.removeItem(fulfillmentKey);
        localStorage.setItem(GUEST_CART_SCHEMA_KEY, GUEST_CART_SCHEMA);
      }
      savedCart = loadInitial(cartKey, [], checkoutStorage);
    } else {
      savedCart = loadInitial(cartKey, [], checkoutStorage);
    }
    setItems(validCartItems(savedCart));
    setTableCode(loadInitial(tableKey, null, checkoutStorage));
    setFulfillmentState(loadInitial(fulfillmentKey, { orderType: 'DINE_IN', customerName: '', customerPhone: '', deliveryAddress: '' }, checkoutStorage));
    setHydratedKey(cartKey);
  }, [cartKey, checkoutStorage, fulfillmentKey, loading, tableKey, userId]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      checkoutStorage.setItem(cartKey, JSON.stringify(items));
      // Xóa khóa dùng chung của các bản cũ để nó không thể xuất hiện lại ở lần tải sau.
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore quota / private mode */
    }
  }, [cartKey, checkoutStorage, hydratedKey, items]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      if (tableCode) checkoutStorage.setItem(tableKey, JSON.stringify(tableCode));
      else checkoutStorage.removeItem(tableKey);
    } catch {
      /* ignore */
    }
  }, [cartKey, checkoutStorage, hydratedKey, tableCode, tableKey]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      checkoutStorage.setItem(fulfillmentKey, JSON.stringify(fulfillment));
    } catch {
      /* ignore */
    }
  }, [cartKey, checkoutStorage, fulfillment, fulfillmentKey, hydratedKey]);

  // Giữ hàm ổn định giữa các lần render. Menu dùng hàm này trong effect để nhận bàn từ QR/
  // URL; nếu hàm đổi ở mỗi render thì effect tự gọi lại vô hạn khi có ?table=T01.
  const setFulfillment = useCallback((patch) => {
    setFulfillmentState((prev) => {
      const changed = Object.entries(patch).some(([key, value]) => prev[key] !== value);
      return changed ? { ...prev, ...patch } : prev;
    });
  }, []);

  const addItem = (product, { size, toppings = [], quantity = 1, unitPrice, sugar, ice, note }) => {
    const key = itemKey(product.id, size, toppings, sugar, ice, note);
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + quantity } : i));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          name: product.name,
          imageUrl: product.imageUrl,
          size: size || null,
          toppings,
          sugar: sugar || null,
          ice: ice || null,
          note: note?.trim() || null,
          unitPrice,
          quantity,
        },
      ];
    });
  };

  const updateQuantity = (key, quantity) => {
    setItems((prev) =>
      quantity <= 0 ? prev.filter((i) => i.key !== key) : prev.map((i) => (i.key === key ? { ...i, quantity } : i))
    );
  };

  const removeItem = (key) => setItems((prev) => prev.filter((i) => i.key !== key));
  const clear = () => setItems([]);
  // Dùng khi khách hủy/thất bại thanh toán online: trả đúng các món về giỏ của tài khoản đó.
  const restoreItems = (savedItems) => setItems(validCartItems(savedItems));

  const subtotal = useMemo(() => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0), [items]);
  const count = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        clear,
        restoreItems,
        subtotal,
        count,
        tableCode,
        setTableCode,
        fulfillment,
        setFulfillment,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart phải dùng trong CartProvider');
  return ctx;
}
