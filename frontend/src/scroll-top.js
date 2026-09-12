let attempts=0;
const boot=window.setInterval(()=>{
  if(!document.querySelector('.customer-app')||document.querySelector('.scroll-top')){if(++attempts>30||document.querySelector('.scroll-top'))window.clearInterval(boot);return}
  const button=document.createElement('button');button.className='scroll-top';button.setAttribute('aria-label','Lên đầu trang');button.innerHTML='↑';
  button.onclick=()=>window.scrollTo({top:0,behavior:'smooth'});document.body.append(button);
  const toggle=()=>button.classList.toggle('visible',window.scrollY>420);window.addEventListener('scroll',toggle,{passive:true});toggle();window.clearInterval(boot);
},50);

