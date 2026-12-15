import { ArrowRight, ChevronLeft, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, X} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import { useLanguage } from '../lib/useLanguage';
import { api } from '../lib/api';
import { beginSocialLogin } from '../lib/socialLogin';

const ROLE_HOME = {
  CUSTOMER: '/',
  BARISTA: '/pha-che',
  CASHIER: '/thu-ngan',
  MANAGER: '/quan-ly',
  OWNER: '/quan-ly',
};

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [warming, setWarming] = useState(true);
  const english = useLanguage() === 'en';

  useEffect(() => {
    api.warmIdentityService().catch(() => {}).finally(() => setWarming(false));
  }, []);

  const socialLogin = async (provider) => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await beginSocialLogin(provider, location.state?.from?.pathname || '/');
    } catch (err) {
      setError(err.message || 'Không thể bắt đầu đăng nhập. Vui lòng thử lại.');
      setLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await login(identifier, password);
      const target = location.state?.from?.pathname || ROLE_HOME[session.role] || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell auth-shell-refined">
      <aside className="auth-side auth-side-refined">
        <div className="auth-photo" aria-hidden="true" />
        <div className="auth-photo-overlay" aria-hidden="true" />
        <Link to="/" className="auth-side-logo">
          <BrandLogo height={54} />
        </Link>
        <div className="auth-side-copy">
          <span className="auth-kicker">{english ? 'NĂM THÁNG MEMBERS' : 'THÀNH VIÊN NĂM THÁNG'}</span>
          <h2>{english ? <>A familiar corner,<br />for every return.</> : <>Một góc quen,<br />cho những ngày trở lại.</>}</h2>
          <p>{english ? 'Sign in to save your favourite flavours, manage orders and receive member-only offers.' : 'Đăng nhập để lưu lại hương vị yêu thích, quản lý đơn hàng và nhận những ưu đãi dành riêng cho bạn.'}</p>
          <div className="auth-side-note"><ShieldCheck size={17} /><span>{english ? 'Your information is always protected.' : 'Thông tin của bạn luôn được bảo vệ.'}</span></div>
        </div>
      </aside>
      <main className="auth-form-wrap auth-form-wrap-refined">
        <Link to="/" className="auth-back"><ChevronLeft size={17} /> {english ? 'Back to home' : 'Về trang chủ'}</Link>
        <form className="auth-form" onSubmit={submit}>
          <Link to="/" className="auth-form-logo"><BrandLogo height={48} /></Link>
          <h1>{english ? 'Sign in' : 'Đăng nhập'}</h1>
          <p className="sub">{english ? 'Continue your journey with Năm Tháng.' : 'Tiếp tục hành trình của bạn tại Năm Tháng.'}</p>
          {error && <div className="form-error">{error}</div>}
          <div className="field">
            <label>{english ? 'Username or email' : 'Tên đăng nhập hoặc email'}</label>
            <div className="auth-input"><Mail size={18} /><input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={english ? 'Enter your username or email' : 'Nhập tên đăng nhập hoặc email'} required autoFocus />{identifier && (
  <button type="button" className="input-clear-btn" onClick={() => setIdentifier('')} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>{english ? 'Password' : 'Mật khẩu'}</label>
            <div className="auth-input">
              <LockKeyhole size={18} />
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={english ? 'Enter password' : 'Nhập mật khẩu'} autoComplete="current-password" required />{password && (
  <button type="button" className="input-clear-btn" onClick={() => setPassword('')} aria-label="Xóa mật khẩu" tabIndex={-1}>
    <X size={13} />
  </button>
)}
              {password && (
                <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? (english ? 'Hide password' : 'Ẩn mật khẩu') : (english ? 'Show password' : 'Hiện mật khẩu')}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )}
            </div>
          </div>
          <div className="auth-forgot-password"><Link to="/quen-mat-khau">{english ? 'Forgot password?' : 'Quên mật khẩu?'}</Link></div>
          <button className="primary" disabled={loading || warming}>
            {loading ? (english ? 'Signing in...' : 'Đang đăng nhập...') : warming ? (english ? 'Preparing secure connection...' : 'Đang kết nối máy chủ...') : <>{english ? 'Sign in' : 'Đăng nhập'} <ArrowRight size={17} /></>}
          </button>
          <div className="auth-divider"><span>{english ? 'or continue with' : 'hoặc tiếp tục với'}</span></div>
          <div className="auth-social-grid">
            <button type="button" className="auth-social google" disabled={loading} onClick={() => socialLogin('Google')}><span className="social-mark">G</span> Google</button>
            <button type="button" className="auth-social facebook" disabled={loading} onClick={() => socialLogin('Facebook')}><span className="social-mark">f</span> Facebook</button>
          </div>
          <p className="form-hint">
            {english ? 'No account yet?' : 'Chưa có tài khoản?'} <Link className="link-btn" to="/dang-ky">{english ? 'Register now' : 'Đăng ký ngay'}</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
