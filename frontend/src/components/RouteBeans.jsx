import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const BEAN_COUNT = 15;

function makeBeans() {
  return Array.from({ length: BEAN_COUNT }, (_, index) => ({
    id: `${Date.now()}-${index}`,
    left: 4 + Math.round(Math.random() * 92),
    delay: Math.round(Math.random() * 900),
    duration: 4200 + Math.round(Math.random() * 1600),
    size: 8 + Math.round(Math.random() * 7),
    drift: Math.round((Math.random() - 0.5) * 48),
    rotate: 220 + Math.round(Math.random() * 300),
  }));
}

// Hiệu ứng chuyển trang: chỉ chạy khi URL thay đổi, không chặn thao tác của khách.
export default function RouteBeans() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const [beans, setBeans] = useState([]);

  useEffect(() => {
    if (pathname === previousPath.current) return undefined;
    previousPath.current = pathname;

    setBeans(makeBeans());
    const cleanup = window.setTimeout(() => setBeans([]), 6500);
    return () => window.clearTimeout(cleanup);
  }, [pathname]);

  if (!beans.length) return null;

  return (
    <div className="route-beans" aria-hidden="true">
      {beans.map((bean) => (
        <span
          key={bean.id}
          className="route-bean"
          style={{
            left: `${bean.left}%`,
            width: bean.size,
            height: bean.size * 1.3,
            animationDelay: `${bean.delay}ms`,
            animationDuration: `${bean.duration}ms`,
            '--drift': `${bean.drift}px`,
            '--rotate': `${bean.rotate}deg`,
          }}
        />
      ))}
    </div>
  );
}

