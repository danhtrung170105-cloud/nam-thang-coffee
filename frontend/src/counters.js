let checks = 0;
const bootstrap = window.setInterval(() => {
  const menu = document.querySelector('.menu-layout');
  if (!menu || document.querySelector('.coffee-numbers')) {
    if (++checks > 30 || document.querySelector('.coffee-numbers')) window.clearInterval(bootstrap);
    return;
  }
  const section = document.createElement('section');
  section.className = 'coffee-numbers';
  section.innerHTML = `<p class="numbers-kicker">NĂM THÁNG COFFEE</p><h2>Một chỗ ngồi, thật nhiều kỷ niệm.</h2><div class="numbers-grid"><article><strong data-target="1200" data-suffix="+">0</strong><span>KHÁCH HÀNG<br>THÀNH VIÊN</span></article><article><strong data-target="15000" data-suffix="+">0</strong><span>LY CÀ PHÊ<br>ĐÃ PHỤC VỤ</span></article><article><strong data-target="4" data-suffix=".9/5">0</strong><span>ĐIỂM ĐÁNH GIÁ<br>TỪ KHÁCH HÀNG</span></article><article><strong data-target="3" data-prefix="0">0</strong><span>KHÔNG GIAN<br>GẶP GỠ</span></article></div>`;
  menu.before(section); window.clearInterval(bootstrap);
  const numbers = [...section.querySelectorAll('[data-target]')];
  const animate = () => { section.classList.add('is-visible'); numbers.forEach((el,index) => { const end=Number(el.dataset.target),prefix=el.dataset.prefix||'',suffix=el.dataset.suffix||'',start=performance.now()+index*110,duration=1250; const tick=now=>{if(now<start){requestAnimationFrame(tick);return}const value=Math.min(end,Math.floor(end*Math.min(1,(now-start)/duration)));el.textContent=prefix+value+suffix;if(value<end)requestAnimationFrame(tick)};requestAnimationFrame(tick); }); };
  new IntersectionObserver(entries => {if(entries[0].isIntersecting)animate()},{threshold:.35}).observe(section);
},50);

