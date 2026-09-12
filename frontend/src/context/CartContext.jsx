import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const STORAGE_KEY = 'namthang.cart';
const TABLE_KEY = 'namthang.table';
const FULFILLMENT_KEY = 'namthang.fulfillment';

function loadInitial(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function itemKey(productId, size, toppings, sugar, ice, note) {
  return `${productId}::${size || ''}::${(toppings || []).slice().sort().join(',')}::${sugar || ''}::${ice || ''}::${note || ''}`;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => loadInitial(STORAGE_KEY, []));
  const [tableCode, setTableCode] = useState(() => loadInitial(TABLE_KEY, null));
  const [fulfillment, setFulfillmentState] = useState(() =>
    loadInitial(FULFILLMENT_KEY, { orderType: 'DINE_IN', customerName: '', customerPhone: '', deliveryAddress: '' })
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* ignore quota / private mode */
    }
  }, [items]);

  useEffect(() => {
    try {
      if (tableCode) localStorage.setItem(TABLE_KEY, JSON.stringify(tableCode));
      else localStorage.removeItem(TABLE_KEY);
    } catch {
      /* ignore */
    }
  }, [tableCode]);

  useEffect(() => {
    try {
      localStorage.setItem(FULFILLMENT_KEY, JSON.stringify(fulfillment));
    } catch {
      /* ignore */
    }
  }, [fulfillment]);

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
