import { useEffect, useState } from 'react';

const BEAN_COUNT = 26;

// Vị trí/độ trễ/tốc độ rơi random nhưng cố định cho mỗi lần mount (không đổi giữa các lần re-render).
const beans = Array.from({ length: BEAN_COUNT }, (_, i) => ({
  id: i,
  left: Math.round(Math.random() * 100),
  delay: Math.round(Math.random() * 1800),
  duration: 5800 + Math.round(Math.random() * 3000),
  size: 10 + Math.round(Math.random() * 10),
  rotate: Math.round(Math.random() * 360),
  drift: Math.round((Math.random() - 0.5) * 60),
}));

/**
 * Hiệu ứng hạt cà phê rơi xuống khi khách vừa vào trang chủ — chỉ chạy 1 lần mỗi phiên truy cập
 * (lưu cờ ở sessionStorage), tự ẩn sau khi rơi xong hoặc khi khách bấm vào bất kỳ đâu.
 */
export default function IntroBeans() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem('namthang.intro.seen') === '1';
    } catch {
      seen = false;
    }
    if (seen) return undefined;

    setVisible(true);
    try {
      sessionStorage.setItem('namthang.intro.seen', '1');
    } catch {
      /* trình duyệt chặn sessionStorage — vẫn chạy hiệu ứng lần này, chỉ là có thể lặp lại ở lần sau */
    }

    const timer = window.setTimeout(() => setVisible(false), 10800);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="intro-beans" onClick={() => setVisible(false)} aria-hidden="true">
      {beans.map((b) => (
        <span
          key={b.id}
          className="intro-bean"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.size * 1.3,
            animationDelay: `${b.delay}ms`,
            animationDuration: `${b.duration}ms`,
            '--drift': `${b.drift}px`,
            '--rotate': `${b.rotate}deg`,
          }}
        />
      ))}
    </div>
  );
}
