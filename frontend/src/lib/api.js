// Ở máy local, một API gateway phục vụ tất cả endpoint qua VITE_API_URL. Trên Render,
// từng microservice có URL riêng nên frontend tự chọn đúng service theo prefix API.
// Nếu biến riêng chưa được cấu hình, vẫn lùi về VITE_API_URL để tương thích gateway cũ.
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
const IDENTITY_BASE_URL = import.meta.env.VITE_IDENTITY_API_URL || BASE_URL;
const CATALOG_BASE_URL = import.meta.env.VITE_CATALOG_API_URL || BASE_URL;
const ORDER_BASE_URL = import.meta.env.VITE_ORDER_API_URL || BASE_URL;
const INVENTORY_BASE_URL = import.meta.env.VITE_INVENTORY_API_URL || BASE_URL;
const LOYALTY_BASE_URL = import.meta.env.VITE_LOYALTY_API_URL || BASE_URL;
const PAYMENT_BASE_URL = import.meta.env.VITE_PAYMENT_API_URL || BASE_URL;
const AI_BASE_URL = import.meta.env.VITE_AI_API_URL || BASE_URL;
// FIX: trước đây không có biến riêng cho realtime-service nên lib/ws.js phải dùng tạm
// BASE_URL (URL của identity-service) để suy ra địa chỉ WebSocket — identity-service không
// có endpoint "/ws" và yêu cầu đăng nhập trên mọi path, nên trình duyệt luôn bị CORS chặn
// (thiếu Access-Control-Allow-Credentials) và STOMP client cứ retry vô hạn. Không được lùi về
// BASE_URL: nếu chưa cấu hình realtime-service thì tắt realtime an toàn, thay vì kết nối nhầm
// identity-service và tạo lỗi CORS liên tục.
const configuredRealtimeUrl = import.meta.env.VITE_REALTIME_API_URL || (BASE_URL.startsWith('/') ? window.location.origin : null);
const normalizeServiceUrl = (url) => url?.replace(/\/api\/?$/, '').replace(/\/+$/, '');
// Một biến môi trường cấu hình nhầm realtime bằng URL identity cũng nguy hiểm y như khi
// không cấu hình: SockJS sẽ retry vô hạn và Console đầy lỗi CORS. Tắt realtime an toàn
// trong cả hai trường hợp; chỉ service realtime thật mới được phép mở kết nối.
const REALTIME_BASE_URL = normalizeServiceUrl(configuredRealtimeUrl) === normalizeServiceUrl(IDENTITY_BASE_URL)
  ? null
  : configuredRealtimeUrl;
const TOKEN_KEY = 'namthang.token';
// MỚI (kiến trúc microservices): access token nay chỉ sống 15 phút (trước là 1 ngày) nên cần
// refresh token dài hạn để tự làm mới mà không bắt khách đăng nhập lại liên tục — xem
// ARCHITECTURE.md mục 4.1. Lưu cùng cơ chế localStorage như token cũ.
const REFRESH_TOKEN_KEY = 'namthang.refreshToken';
export const AUTH_EXPIRED_EVENT = 'namthang:auth-expired';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* trình duyệt chặn localStorage (chế độ ẩn danh) — bỏ qua, người dùng sẽ phải đăng nhập lại mỗi lần tải trang */
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setRefreshToken(token) {
  try {
    if (token) localStorage.setItem(REFRESH_TOKEN_KEY, token);
    else localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    /* như setToken() ở trên */
  }
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Gộp nhiều request 401 xảy ra cùng lúc (vd nhiều lời gọi song song khi vừa hết hạn access
// token) thành đúng 1 lần gọi /auth/refresh, tránh việc mỗi request tự refresh riêng khiến
// refresh token bị "dùng" (và xoay vòng) nhiều lần liên tiếp.
let refreshPromise = null;
let orderWarmPromise = null;
let catalogWarmPromise = null;
let identityWarmPromise = null;
let paymentWarmPromise = null;

function baseUrlFor(path) {
  if (/^\/(auth|users|customer-memories)(?:\/|$)/.test(path)) return IDENTITY_BASE_URL;
  if (/^\/(products|categories|toppings|promotions)(?:\/|$)/.test(path)) return CATALOG_BASE_URL;
  if (/^\/(orders|tables|reservations|dashboard)(?:\/|$)/.test(path)) return ORDER_BASE_URL;
  if (/^\/inventory(?:\/|$)/.test(path)) return INVENTORY_BASE_URL;
  if (/^\/loyalty(?:\/|$)/.test(path)) return LOYALTY_BASE_URL;
  if (/^\/payments(?:\/|$)/.test(path)) return PAYMENT_BASE_URL;
  if (/^\/ai(?:\/|$)/.test(path)) return AI_BASE_URL;
  return BASE_URL;
}

async function tryRefresh() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const rt = getRefreshToken();
    if (!rt) return false;
    try {
      const res = await fetch(`${IDENTITY_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) throw new Error('refresh thất bại');
      const session = await res.json();
      setToken(session.accessToken);
      setRefreshToken(session.refreshToken);
      return true;
    } catch {
      setToken(null);
      setRefreshToken(null);
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function request(path, { method = 'GET', body, auth = true, params, _retried } = {}) {
  let url = `${baseUrlFor(path)}${path}`;
  if (params) {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    if (query) url += `?${query}`;
  }

  const headers = { 'Content-Type': 'application/json' };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  // Render có thể cần vài chục giây để đánh thức Web Service sau thời gian không có
  // truy cập. Mốc 8 giây cũ làm checkout tự hủy request trước khi order-service kịp
  // phản hồi và báo lỗi giả "Máy chủ chưa phản hồi". Vẫn có giới hạn để không chờ vô hạn.
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45000);
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiError('Máy chủ đang khởi động hoặc chưa phản hồi. Vui lòng thử lại sau ít phút.', 504);
    }
    throw new ApiError('Không thể kết nối tới máy chủ.', 0);
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (res.status === 204) return null;

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    // MỚI: access token hết hạn (401) khi đang đăng nhập -> âm thầm làm mới bằng refresh
    // token rồi thử lại ĐÚNG 1 LẦN, khách không thấy lỗi/không bị văng ra trang đăng nhập
    // giữa chừng. Không áp dụng cho chính request /auth/refresh (tránh vòng lặp) hay các
    // request không cần đăng nhập (auth=false).
    // /auth/login và /auth/register luôn phải hiển thị nguyên nhân xác thực trả về (ví dụ
    // mật khẩu sai). Không được lấy refresh token cũ để thử làm mới ở đây, nếu không lỗi
    // nhập sai sẽ bị thay bằng thông báo "Phiên đăng nhập đã hết hạn".
    const isCredentialSubmission = path === '/auth/login' || path === '/auth/register';
    if (res.status === 401 && auth && !_retried && path !== '/auth/refresh' && !isCredentialSubmission) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request(path, { method, body, auth, params, _retried: true });
      }
      // Phiên cũ (trước khi có refresh token), refresh token hết hạn hoặc token bị
      // thu hồi không nên để giao diện nhân viên tưởng rằng vẫn đang đăng nhập.
      // AuthContext sẽ nhận event và đưa người dùng về màn hình đăng nhập.
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      throw new ApiError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401);
    }
    const message = (data && data.message) || `Lỗi ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return data;
}

export const api = {
  get: (path, params) => request(path, { params }),
  post: (path, body, params) => request(path, { method: 'POST', body, params }),
  patch: (path, body, params) => request(path, { method: 'PATCH', body, params }),
  del: (path) => request(path, { method: 'DELETE' }),
  // Render có thể đưa service miễn phí vào trạng thái ngủ. Đánh thức Order bằng endpoint
  // công khai ngay từ lúc khách vào web, để lần bấm "Xác nhận đặt món" không phải chờ cold start.
  warmOrderService: () => {
    if (!orderWarmPromise) {
      orderWarmPromise = request('/tables/available', { auth: false }).catch((error) => {
        orderWarmPromise = null;
        throw error;
      });
    }
    return orderWarmPromise;
  },
  // Order luôn gọi Catalog để kiểm tra giá/size/topping khi tạo đơn, nên cần đánh thức
  // cả hai service cùng lúc. Nếu chỉ đánh thức Order, nút đặt món vẫn phải chờ Catalog ngủ.
  warmCatalogService: () => {
    if (!catalogWarmPromise) {
      catalogWarmPromise = request('/products', { auth: false, params: { available: true } }).catch((error) => {
        catalogWarmPromise = null;
        throw error;
      });
    }
    return catalogWarmPromise;
  },
  // Đánh thức Identity lúc khách mở trang đăng nhập/đăng ký, để request xác thực thực tế
  // không phải chịu toàn bộ thời gian cold-start của Render free tier.
  warmIdentityService: () => {
    if (!identityWarmPromise) {
      identityWarmPromise = request('/auth/warm', { auth: false }).catch((error) => {
        identityWarmPromise = null;
        throw error;
      });
    }
    return identityWarmPromise;
  },
  // Thanh toán là bước nhạy cảm: làm nóng service ngay khi vào checkout, trước khi khách
  // tạo đơn. Không tạo giao dịch hay gọi cổng thanh toán tại đây.
  warmPaymentService: () => {
    if (!paymentWarmPromise) {
      let warming;
      warming = request('/payments/warm', { auth: false }).finally(() => {
        if (paymentWarmPromise === warming) paymentWarmPromise = null;
      });
      paymentWarmPromise = warming;
    }
    return paymentWarmPromise;
  },
};

export { ApiError, BASE_URL, REALTIME_BASE_URL };
