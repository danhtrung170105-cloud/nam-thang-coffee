const products=[
  {name:'Cà phê sữa đá',category:'Cà phê',price:'29.000đ',image:'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=160&q=85'},
  {name:'Matcha Latte',category:'Matcha',price:'45.000đ',image:'https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=160&q=85'},
  {name:'Trà đào cam sả',category:'Trà',price:'42.000đ',image:'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=160&q=85'},
  {name:'Chocolate đá xay',category:'Đá xay',price:'49.000đ',image:'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=160&q=85'},
  {name:'Bạc xỉu',category:'Cà phê',price:'32.000đ',image:'https://images.unsplash.com/photo-1512568400610-62da28bc8a13?auto=format&fit=crop&w=160&q=85'},
  {name:'Croissant bơ',category:'Bánh',price:'28.000đ',image:'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=160&q=85'}
];
let panel;
function remove(){panel?.remove();panel=null}
function render(input){
  const query=input.value.trim().toLocaleLowerCase('vi');remove();if(!query)return;
  const found=products.filter(p=>`${p.name} ${p.category}`.toLocaleLowerCase('vi').includes(query)).slice(0,4);
  panel=document.createElement('div');panel.className='header-suggestion-panel';
  panel.innerHTML=found.length?`<p>Gợi ý trong thực đơn</p>${found.map(p=>`<button type="button" data-name="${p.name}"><img src="${p.image}" alt=""><span><b>${p.name}</b><small>${p.category} · ${p.price}</small></span><em>→</em></button>`).join('')}`:'<p class="no-match">Không tìm thấy món phù hợp.</p>';
  document.body.append(panel);const r=input.closest('.header-search').getBoundingClientRect();panel.style.left=`${Math.max(16,r.left)}px`;panel.style.top=`${r.bottom+8}px`;panel.style.width=`${Math.max(260,r.width)}px`;
  panel.querySelectorAll('button').forEach(btn=>btn.addEventListener('mousedown',e=>{e.preventDefault();input.value=btn.dataset.name;input.dispatchEvent(new Event('input',{bubbles:true}));remove();document.querySelector('.menu-layout')?.scrollIntoView({behavior:'smooth',block:'start'})}));
}
let tries=0;const timer=setInterval(()=>{const input=document.querySelector('.header-search input');if(input){input.addEventListener('input',()=>render(input));input.addEventListener('focus',()=>render(input));input.addEventListener('blur',()=>setTimeout(remove,140));addEventListener('scroll',remove,{passive:true});clearInterval(timer)}else if(++tries>30)clearInterval(timer)},50);

