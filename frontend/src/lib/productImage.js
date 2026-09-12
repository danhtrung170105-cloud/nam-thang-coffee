const images = {
  coffee: 'https://images.unsplash.com/photo-1664515725552-d47d97e7da3a?auto=format&fit=crop&w=900&q=85',
  matcha: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=900&q=85',
  tea: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=900&q=85',
  juice: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?auto=format&fit=crop&w=900&q=85',
  smoothie: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=900&q=85',
  pastry: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85',
  fallback: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=85',
};

export function productImage(product = {}) {
  const text = `${product.name || ''} ${product.category?.name || ''}`.toLocaleLowerCase('vi');
  if (/matcha/.test(text)) return images.matcha;
  if (/trà|tea/.test(text)) return images.tea;
  if (/cam ép|nước ép|juice/.test(text)) return images.juice;
  if (/sinh tố|đá xay|smoothie|chocolate/.test(text)) return images.smoothie;
  if (/bánh|croissant|cake/.test(text)) return images.pastry;
  if (/cà phê|cafe|bạc xỉu|coffee/.test(text)) return images.coffee;
  return product.imageUrl || images.fallback;
}

export const fallbackProductImage = images.fallback;
