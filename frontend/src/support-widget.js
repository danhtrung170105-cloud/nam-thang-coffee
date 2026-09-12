let tries = 0;
const timer = window.setInterval(() => {
  if (!document.querySelector('.customer-app') || document.querySelector('.support-widget')) {
    if (++tries > 30 || document.querySelector('.support-widget')) window.clearInterval(timer);
    return;
  }
  const widget = document.createElement('div');
  widget.className = 'support-widget';
  widget.innerHTML = `<div class="support-panel"><button class="support-close" aria-label="Đóng hỗ trợ">×</button><small>HỖ TRỢ NĂM THÁNG</small><h3>Bạn cần hỗ trợ gì?</h3><p>Tra cứu đơn hàng, phản hồi về món hoặc báo một vấn đề cần quán xử lý.</p><button class="support-action">🧾 Tra cứu đơn hàng</button><button class="support-action">⚠️ Báo vấn đề với món/đơn</button><button class="support-action">💬 Gửi góp ý dịch vụ</button><a href="tel:0909123456">Gọi quán: 0909 123 456</a></div><button class="support-fab" aria-label="Mở hỗ trợ Năm Tháng">✦</button>`;
  document.body.append(widget);
  const panel = widget.querySelector('.support-panel');
  widget.querySelector('.support-fab').onclick = () => panel.classList.toggle('open');
  widget.querySelector('.support-close').onclick = () => panel.classList.remove('open');
  window.clearInterval(timer);
}, 50);

