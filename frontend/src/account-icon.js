const userIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.7-3.3 3-5 6.5-5s5.8 1.7 6.5 5"/></svg>';
let attempts=0;const watcher=setInterval(()=>{const button=document.querySelector('.signup-nav');if(button){const label=button.textContent.replace('👤','').trim();button.innerHTML=`${userIcon}<span>${label}</span>`;clearInterval(watcher)}else if(++attempts>30)clearInterval(watcher)},50);

