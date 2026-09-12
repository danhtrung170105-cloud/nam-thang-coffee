const navActions=[
  {label:'Trang chủ',target:()=>window.scrollTo({top:0,behavior:'smooth'})},
  {label:'Thực đơn',target:()=>document.querySelector('.menu-layout')?.scrollIntoView({behavior:'smooth',block:'start'})},
  {label:'Đơn của tôi',target:()=>document.querySelector('.cart')?.scrollIntoView({behavior:'smooth',block:'start'})}
];
let tries=0;const timer=setInterval(()=>{const nav=document.querySelector('.customer-head nav');if(nav){navActions.forEach(({label,target})=>{const button=[...nav.querySelectorAll('button')].find(x=>x.textContent.trim()===label);if(!button)return;button.addEventListener('click',event=>{event.stopPropagation();target();[...nav.querySelectorAll('button')].forEach(x=>x.classList.remove('active'));button.classList.add('active')})});clearInterval(timer)}else if(++tries>30)clearInterval(timer)},50);

