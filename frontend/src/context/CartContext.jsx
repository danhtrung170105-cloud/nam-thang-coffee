import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);
const STORAGE_KEY = 'namthang.cart';
const TABLE_KEY = 'namthang.table';
const FULFILLMENT_KEY = 'namthang.fulfillment';
const LEGACY_DEMO_PRODUCT_IDS = new Set([1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009]);

function loadInitial(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function storageKey(base, userId) {
  return `${base}.${userId ? `user-${userId}` : 'guest'}`;
}

// Các bản web cũ từng lưu menu dự phòng với mã 1001–1009. Những mã này không
// tồn tại trong Catalog thật (mã 1–9), nên giữ lại sẽ làm Order Service báo
// "Không có sản phẩm". Bỏ riêng các dòng legacy, không đụng món thật của khách.
function validCartItems(value) {
  return Array.isArray(value) ? value.filter((item) => !LEGACY_DEMO_PRODUCT_IDS.has(Number(item?.productId))) : [];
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
    const legacyGuestCart = userId ? [] : loadInitial(STORAGE_KEY, []);
    const savedCart = loadInitial(cartKey, legacyGuestCart);
    setItems(validCartItems(savedCart));
    setTableCode(loadInitial(tableKey, null));
    setFulfillmentState(loadInitial(fulfillmentKey, { orderType: 'DINE_IN', customerName: '', customerPhone: '', deliveryAddress: '' }));
    setHydratedKey(cartKey);
  }, [cartKey, fulfillmentKey, loading, tableKey, userId]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      localStorage.setItem(cartKey, JSON.stringify(items));
      // Xóa khóa dùng chung của các bản cũ để nó không thể xuất hiện lại ở lần tải sau.
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore quota / private mode */
    }
  }, [cartKey, hydratedKey, items]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      if (tableCode) localStorage.setItem(tableKey, JSON.stringify(tableCode));
      else localStorage.removeItem(tableKey);
    } catch {
      /* ignore */
    }
  }, [cartKey, hydratedKey, tableCode, tableKey]);

  useEffect(() => {
    if (hydratedKey !== cartKey) return;
    try {
      localStorage.setItem(fulfillmentKey, JSON.stringify(fulfillment));
    } catch {
      /* ignore */
    }
  }, [cartKey, fulfillment, fulfillmentKey, hydratedKey]);

  const setFulfillment = (patch) => setFulfillmentState((prev) => ({ ...prev, ...patch }));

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
