const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
const TOKEN_KEY = 'namthang.token';
// MỚI (kiến trúc microservices): access token nay chỉ sống 15 phút (trước là 1 ngày) nên cần
// refresh token dài hạn để tự làm mới mà không bắt khách đăng nhập lại liên tục — xem
// ARCHITECTURE.md mục 4.1. Lưu cùng cơ chế localStorage như token cũ.
const REFRESH_TOKEN_KEY = 'namthang.refreshToken';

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

async function tryRefresh() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const rt = getRefreshToken();
    if (!rt) return false;
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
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
  let url = `${BASE_URL}${path}`;
  if (params) {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    if (query) url += `?${query}`;
  }

  const headers = { 'Content-Type': 'application/json' };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  // Không để giao diện chờ vô hạn khi Docker/gateway có mở cổng nhưng service phía sau
  // bị treo. Người dùng sẽ nhận được lỗi có thể hiểu được và bấm thử lại được ngay.
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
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
      throw new ApiError('Máy chủ chưa phản hồi. Hãy kiểm tra Docker Desktop và thử lại.', 504);
    }
    throw new ApiError('Không thể kết nối tới máy chủ. Hãy kiểm tra Docker Desktop.', 0);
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
    if (res.status === 401 && auth && !_retried && path !== '/auth/refresh') {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request(path, { method, body, auth, params, _retried: true });
      }
    }
    const message = (data && data.message) || `Lỗi ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return data;
}

export const api = {
  get: (path, params) => request(path, { params }),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body, params) => request(path, { method: 'PATCH', body, params }),
  del: (path) => request(path, { method: 'DELETE' }),
};

export { ApiError, BASE_URL };
