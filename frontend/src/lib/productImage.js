const images = {
  coffee: 'https://images.unsplash.com/photo-1664515725552-d47d97e7da3a?auto=format&fit=crop&w=900&q=85',
  milkCoffee: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=900&q=85',
  matcha: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=900&q=85',
  tea: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=900&q=85',
  milkTea: 'https://images.unsplash.com/photo-1751199956820-ecb919004024?auto=format&fit=crop&w=900&q=85',
  juice: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?auto=format&fit=crop&w=900&q=85',
  smoothie: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=900&q=85',
  pastry: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85',
  flan: 'https://images.unsplash.com/photo-1780798465831-de1e4d58ee46?auto=format&fit=crop&w=900&q=85',
  fallback: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=85',
};

// Dữ liệu mẫu cũ trỏ tới các SVG không còn có trong public/. Không bỏ qua ảnh
// riêng do quản lý tải lên hoặc nhập URL khi chọn ảnh hiển thị của món.
const legacyImages = new Set([
  'ca-phe-sua-da', 'bac-xiu', 'matcha-latte', 'tra-dao-cam-sa',
  'tra-sua-tran-chau', 'nuoc-cam-ep', 'sinh-to-xoai', 'banh-croissant', 'banh-flan',
].map((name) => `/img/menu/${name}.svg`));

export function productImage(product = {}) {
  const customImage = product.imageUrl?.trim();
  if (customImage && !legacyImages.has(customImage)) return customImage;
  const text = `${product.name || ''} ${product.category?.name || ''}`.toLocaleLowerCase('vi');
  if (/bạc\s*xỉu|bac\s*xiu/.test(text)) return images.milkCoffee;
  if (/trà sữa|milk tea|bubble tea/.test(text)) return images.milkTea;
  if (/flan|caramel custard/.test(text)) return images.flan;
  if (/matcha/.test(text)) return images.matcha;
  if (/trà|tea/.test(text)) return images.tea;
  if (/cam ép|nước ép|juice/.test(text)) return images.juice;
  if (/sinh tố|đá xay|smoothie|chocolate/.test(text)) return images.smoothie;
  if (/bánh|croissant|cake/.test(text)) return images.pastry;
  if (/cà phê|cafe|bạc xỉu|coffee/.test(text)) return images.coffee;
  return product.imageUrl || images.fallback;
}

export const fallbackProductImage = images.fallback;
