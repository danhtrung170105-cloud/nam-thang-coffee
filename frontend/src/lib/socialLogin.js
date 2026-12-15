import { api } from './api';

export async function beginSocialLogin(provider, target = '/') {
  const safeTarget = target.startsWith('/') && !target.startsWith('//') && !target.includes('\\') ? target : '/';
  const result = await api.post(`/auth/social/${provider.toLowerCase()}/start`, { origin: window.location.origin });
  const authorizationUrl = new URL(result.authorizationUrl);
  const expectedHost = provider.toLowerCase() === 'google' ? 'accounts.google.com' : 'www.facebook.com';
  if (authorizationUrl.protocol !== 'https:' || authorizationUrl.hostname !== expectedHost) throw new Error('Địa chỉ đăng nhập không hợp lệ.');
  sessionStorage.setItem('namthang.social-return', safeTarget);
  window.location.assign(authorizationUrl.href);
}
