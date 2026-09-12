const prompts=['Xin chào, bạn cần gì hôm nay?','Tìm cà phê cho một buổi học bài...','Muốn một món ít ngọt?','Thử Matcha Latte nhé...'];
let index=0,position=0,removing=false,pause=0;
function tick(input){
  if(document.activeElement===input||input.value)return;
  const phrase=(window.NamThangSearchPrompts||prompts)[index];
  if(pause){pause--;return}
  if(!removing){position++;input.placeholder=phrase.slice(0,position);if(position>=phrase.length){pause=18;removing=true}}
  else{position--;input.placeholder=phrase.slice(0,position);if(position<=0){removing=false;index=(index+1)%prompts.length;pause=5}}
}
let attempts=0;const finder=setInterval(()=>{const input=document.querySelector('.header-search input');if(input){setInterval(()=>tick(input),65);input.addEventListener('input',()=>{const original=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=()=>{};setTimeout(()=>{Element.prototype.scrollIntoView=original},0)},{capture:true});clearInterval(finder)}else if(++attempts>30)clearInterval(finder)},50);

