import { useEffect, useState } from 'react';
import { resolveQrAddress } from './qrAddress';

export function useQrAddress() {
  const [address, setAddress] = useState(() => resolveQrAddress(window.location.origin, null));
  useEffect(() => {
    let active = true;
    let pending;
    const refresh = async () => {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch('/runtime/lan.json', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Runtime unavailable');
        const config = await response.json();
        if (active) setAddress(resolveQrAddress(window.location.origin, config.baseUrl));
      } catch {
        // Không lấy địa chỉ cũ từ localStorage hoặc bundle build trước đó.
        if (active) setAddress(resolveQrAddress(window.location.origin, null));
      } finally {
        window.clearTimeout(timeout);
        pending = null;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      pending?.abort();
    };
  }, []);
  return address;
}
