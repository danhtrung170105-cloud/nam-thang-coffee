export const isLoopback = (hostname) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export function resolveQrAddress(origin, runtimeBaseUrl) {
  const current = new URL(origin);
  const localOrigin = isLoopback(current.hostname) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(current.hostname);
  if (!localOrigin) return current.origin;
  if (runtimeBaseUrl) {
    try {
      const runtime = new URL(runtimeBaseUrl);
      if (runtime.protocol === 'http:' && !runtime.username && !runtime.password && runtime.pathname === '/' && !runtime.search && !runtime.hash && !isLoopback(runtime.hostname)) {
        return runtime.origin;
      }
    } catch { /* Chưa có địa chỉ mạng hợp lệ. */ }
  }
  return isLoopback(current.hostname) ? null : current.origin;
}
