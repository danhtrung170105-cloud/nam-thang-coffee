let attempts = 0;
const timer = window.setInterval(() => {
  const copy = document.querySelector('.hero-copy > p:not(.eyebrow)');
  if (copy || attempts++ > 20) {
    if (copy) copy.textContent = 'Có những ngày chỉ cần một ly cà phê, vài người bạn và một chỗ ngồi để tuổi trẻ ở lại lâu hơn.';
    window.clearInterval(timer);
  }
}, 50);

