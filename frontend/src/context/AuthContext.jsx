import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, AUTH_EXPIRED_EVENT, getRefreshToken, getToken, setRefreshToken, setToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get('/auth/me');
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  // Chủ quán có thể khoá nhân sự khi họ vẫn đang mở trang quản trị. Xác thực lại
  // định kỳ để phiên đó tự bị đăng xuất ngay sau khi trạng thái tài khoản đổi,
  // thay vì để giao diện tiếp tục hiển thị như đang đăng nhập đến khi JWT hết hạn.
  useEffect(() => {
    if (!user || !getToken()) return undefined;
    const verifyAccountIsActive = async () => {
      try {
        await api.get('/auth/me');
      } catch (error) {
        // Chỉ tự đăng xuất khi identity-service đã khẳng định phiên không còn hợp lệ.
        // Lỗi mạng tạm thời không được làm nhân viên bị văng khỏi màn hình.
        if (error?.status === 401 || error?.status === 403) {
          setToken(null);
          setRefreshToken(null);
          setUser(null);
        }
      }
    };
    const timer = window.setInterval(verifyAccountIsActive, 10_000);
    return () => window.clearInterval(timer);
  }, [user]);

  useEffect(() => {
    const expireSession = () => {
      setToken(null);
      setRefreshToken(null);
      setUser(null);
      setLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, expireSession);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expireSession);
  }, []);

  const applySession = (session) => {
    setToken(session.accessToken);
    // MỚI: lưu kèm refresh token (field additive trong AuthResponse) để lib/api.js tự làm
    // mới access token khi hết hạn — xem tryRefresh() trong lib/api.js.
    setRefreshToken(session.refreshToken);
    setUser(session);
  };

  const login = async (identifier, password) => {
    const normalizedIdentifier = identifier.trim();
    // Gửi thêm email khi người dùng nhập địa chỉ email để tương thích API cũ đang chạy.
    // API microservice mới dùng `identifier` và bỏ qua field bổ sung này, nên không ảnh
    // hưởng đăng nhập bằng tên đăng nhập sau khi container mới được khởi động lại.
    const session = await api.post('/auth/login', {
      identifier: normalizedIdentifier,
      email: normalizedIdentifier.includes('@') ? normalizedIdentifier : undefined,
      password,
    });
    applySession(session);
    return session;
  };

  const register = async (payload) => {
    const session = await api.post('/auth/register', payload);
    applySession(session);
    return session;
  };

  const logout = () => {
    // MỚI: thu hồi refresh token phía server (best-effort — không chặn đăng xuất phía UI dù
    // gọi mạng thất bại/timeout) để token cũ không dùng lại được nếu bị lộ. Giữ nguyên chữ ký
    // hàm (đồng bộ, không trả Promise) để không ảnh hưởng nơi đang gọi logout().
    const rt = getRefreshToken();
    if (rt) {
      api.post('/auth/logout', { refreshToken: rt }).catch(() => {});
    }
    setToken(null);
    setRefreshToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh: loadMe, acceptSocialSession: applySession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng trong AuthProvider');
  return ctx;
}
