// Dữ liệu dự phòng cho giao diện khách khi catalog-service chưa được triển khai trên cloud.
// Khi API hoạt động, mọi màn hình vẫn ưu tiên dữ liệu thực từ hệ thống.
export const DEMO_CATEGORIES = [
  { id: 1, name: 'Cà phê' }, { id: 4, name: 'Matcha' }, { id: 2, name: 'Trà' }, { id: 3, name: 'Trà sữa' },
  { id: 5, name: 'Nước ép' }, { id: 6, name: 'Sinh tố' }, { id: 7, name: 'Bánh & Ăn nhẹ' },
];

export const DEMO_TOPPINGS = [
  { id: 201, name: 'Trân châu đen', price: 6000, available: true },
  { id: 202, name: 'Thạch cà phê', price: 6000, available: true },
  { id: 203, name: 'Kem cheese', price: 9000, available: true },
];

const category = (id) => DEMO_CATEGORIES.find((item) => item.id === id);
// Phải khớp Catalog thật để khách vẫn có thể thêm món trong lúc service cloud vừa thức dậy.
const coffeeSizes = [{ label: 'S', priceDelta: 0, isDefault: true }, { label: 'M', priceDelta: 5000, isDefault: false }, { label: 'L', priceDelta: 9000, isDefault: false }];
const bacXiuSizes = [{ label: 'S', priceDelta: 0, isDefault: true }, { label: 'L', priceDelta: 8000, isDefault: false }];
const matchaSizes = [{ label: 'S', priceDelta: 0, isDefault: true }, { label: 'L', priceDelta: 10000, isDefault: false }];
const teaSizes = [{ label: 'S', priceDelta: 0, isDefault: true }, { label: 'L', priceDelta: 8000, isDefault: false }];
const milkTeaSizes = [{ label: 'S', priceDelta: 0, isDefault: true }, { label: 'L', priceDelta: 6000, isDefault: false }];

export const DEMO_PRODUCTS = [
  { id: 1, name: 'Cà phê sữa đá', basePrice: 29000, available: true, category: category(1), sizes: coffeeSizes },
  { id: 2, name: 'Bạc xỉu', basePrice: 32000, available: true, category: category(1), sizes: bacXiuSizes },
  { id: 3, name: 'Matcha Latte', basePrice: 45000, available: true, category: category(4), sizes: matchaSizes },
  { id: 4, name: 'Trà đào cam sả', basePrice: 42000, available: true, category: category(2), sizes: teaSizes },
  { id: 5, name: 'Trà sữa trân châu', basePrice: 39000, available: true, category: category(3), sizes: milkTeaSizes },
  { id: 6, name: 'Nước cam ép', basePrice: 35000, available: true, category: category(5), sizes: [] },
  { id: 7, name: 'Sinh tố xoài', basePrice: 38000, available: true, category: category(6), sizes: [] },
  { id: 8, name: 'Bánh croissant bơ', basePrice: 28000, available: true, category: category(7), sizes: [] },
  { id: 9, name: 'Bánh flan caramel', basePrice: 22000, available: true, category: category(7), sizes: [] },
];

const normalized = (value = '') => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export function demoProducts({ categoryId, q } = {}) {
  const search = normalized(q);
  return DEMO_PRODUCTS.filter((product) => (!categoryId || Number(product.category.id) === Number(categoryId)) && (!search || normalized(`${product.name} ${product.category.name}`).includes(search)));
}
export const findDemoProduct = (id) => DEMO_PRODUCTS.find((product) => String(product.id) === String(id));
