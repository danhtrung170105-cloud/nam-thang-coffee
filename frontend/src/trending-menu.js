let attempts=0;
const boot=window.setInterval(()=>{
  const heading=document.querySelector('.section-head');const products=document.querySelector('.products');
  if(!heading||!products){if(++attempts>30)window.clearInterval(boot);return}
  const eyebrow=heading.querySelector('.eyebrow'),title=heading.querySelector('h2');
  if(eyebrow)eyebrow.textContent='ĐƯỢC YÊU THÍCH NHẤT';if(title)title.textContent='Hôm nay mọi người uống gì?';
  products.querySelectorAll('.product').forEach((card,index)=>{if(index<3){const badge=document.createElement('span');badge.className='trend-badge';badge.textContent=index===1?'MỚI':'BÁN CHẠY';card.querySelector('.product-img')?.append(badge)}});
  const link=document.createElement('button');link.className='all-menu-link';link.textContent='Xem toàn bộ thực đơn →';link.onclick=()=>window.scrollTo({top:0,behavior:'smooth'});products.after(link);window.clearInterval(boot);
},50);

