let tries = 0;
const timer = window.setInterval(() => {
  const image = document.querySelector('.hero-photo');
  if (image) {
    image.src = 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1800&q=90';
    image.alt = 'Không gian cà phê Năm Tháng';
    window.clearInterval(timer);
  } else if (++tries > 30) window.clearInterval(timer);
}, 50);

