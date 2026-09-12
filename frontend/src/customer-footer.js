let tries = 0;
const timer = window.setInterval(() => {
  const app = document.querySelector('.customer-app main');
  if (!app || document.querySelector('.site-footer')) {
    if (++tries > 30 || document.querySelector('.site-footer')) window.clearInterval(timer);
    return;
  }
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="footer-grid">
      <section class="footer-brand"><img src="/nam-thang-logo-soft.svg" alt="Logo Năm Tháng Coffee"><div><p>Cà phê, những câu chuyện và một chỗ ngồi để tuổi trẻ ở lại lâu hơn.</p><div class="socials"><a href="#facebook" aria-label="Facebook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3c-3 0-5 2-5 5v3H6v4h3v5h4v-5h3l1-4h-4V9c0-.6.4-1 1-1Z"/></svg></a><a href="#instagram" aria-label="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" class="dot"/></svg></a><a href="#tiktok" aria-label="TikTok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4v10.2a3.8 3.8 0 1 1-3-3.7V8a7 7 0 1 0 7 6.9V9.2c1.1.9 2.5 1.4 4 1.4V7c-3 0-4.6-1.4-5-3h-3Z"/></svg></a></div></div></section>
      <section><h3>Liên hệ</h3><a href="tel:0909123456">0909 123 456</a><a href="mailto:hello@namthang.coffee">hello@namthang.coffee</a><p>07:00 – 22:30, mỗi ngày</p></section>
      <section><h3>Cơ sở</h3><p>Cơ sở 01<br/>Khu vực trường đại học<br/><span>Địa chỉ đang cập nhật</span></p><a href="#locations">Xem chỉ đường →</a></section>
      <section><h3>Khám phá</h3><a href="#story">Câu chuyện Năm Tháng</a><a href="#membership">Thành viên</a><a href="#career">Tuyển dụng</a></section>
    </div>
    <div class="footer-bottom"><span>© 2026 Năm Tháng Coffee. All rights reserved.</span><div><a href="#privacy">Chính sách bảo mật</a><a href="#terms">Điều khoản sử dụng</a></div></div>`;
  app.append(footer);
  window.clearInterval(timer);
}, 50);

