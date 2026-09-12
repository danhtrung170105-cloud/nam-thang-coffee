// Dữ liệu dự phòng cho giao diện khách khi catalog-service chưa được triển khai trên cloud.
// Khi API hoạt động, mọi màn hình vẫn ưu tiên dữ liệu thực từ hệ thống.
export const DEMO_CATEGORIES = [
  { id: 101, name: 'Cà phê' }, { id: 102, name: 'Matcha' }, { id: 103, name: 'Trà' },
  { id: 104, name: 'Nước ép' }, { id: 105, name: 'Sinh tố' }, { id: 106, name: 'Bánh & Ăn nhẹ' },
];

export const DEMO_TOPPINGS = [
  { id: 201, name: 'Trân châu đen', price: 6000, available: true },
  { id: 202, name: 'Thạch cà phê', price: 6000, available: true },
  { id: 203, name: 'Kem cheese', price: 9000, available: true },
];

const category = (id) => DEMO_CATEGORIES.find((item) => item.id === id);
const drinkSizes = [{ label: 'M', priceDelta: 0, isDefault: true }, { label: 'L', priceDelta: 8000, isDefault: false }];

export const DEMO_PRODUCTS = [
  { id: 1001, name: 'Cà phê sữa đá', basePrice: 29000, available: true, category: category(101), sizes: drinkSizes },
  { id: 1002, name: 'Bạc xỉu', basePrice: 32000, available: true, category: category(101), sizes: drinkSizes },
  { id: 1003, name: 'Matcha Latte', basePrice: 45000, available: true, category: category(102), sizes: drinkSizes },
  { id: 1004, name: 'Trà đào cam sả', basePrice: 42000, available: true, category: category(103), sizes: drinkSizes },
  { id: 1005, name: 'Trà sữa trân châu', basePrice: 39000, available: true, category: category(103), sizes: drinkSizes },
  { id: 1006, name: 'Nước cam ép', basePrice: 35000, available: true, category: category(104), sizes: drinkSizes },
  { id: 1007, name: 'Sinh tố xoài', basePrice: 38000, available: true, category: category(105), sizes: drinkSizes },
  { id: 1008, name: 'Bánh croissant bơ', basePrice: 28000, available: true, category: category(106), sizes: [] },
  { id: 1009, name: 'Bánh flan caramel', basePrice: 22000, available: true, category: category(106), sizes: [] },
];

const normalized = (value = '') => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export function demoProducts({ categoryId, q } = {}) {
  const search = normalized(q);
  return DEMO_PRODUCTS.filter((product) => (!categoryId || Number(product.category.id) === Number(categoryId)) && (!search || normalized(`${product.name} ${product.category.name}`).includes(search)));
}
export const findDemoProduct = (id) => DEMO_PRODUCTS.find((product) => String(product.id) === String(id));
