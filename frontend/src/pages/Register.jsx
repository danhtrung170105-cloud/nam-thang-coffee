import { ArrowRight, ChevronLeft, LocateFixed, LockKeyhole, LoaderCircle, Mail, MapPin, Phone, ShieldCheck, UserRound, X} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import { useLanguage } from '../lib/useLanguage';
import { api } from '../lib/api';
import { beginSocialLogin } from '../lib/socialLogin';
import { locateCurrentAddress } from '../lib/geolocation';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ fullName: '', username: '', email: '', phone: '', password: '', address: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [warming, setWarming] = useState(true);
  // MỚI: cho phép khách tự điền địa chỉ giao hàng, hoặc bấm dùng vị trí hiện tại (định vị
  // trình duyệt + tra ngược toạ độ sang địa chỉ) ngay lúc đăng ký, để có sẵn cho lần đặt
  // giao hàng đầu tiên mà không phải gõ lại từ đầu ở bước Thanh toán.
  const [locating, setLocating] = useState(false);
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

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleUseCurrentLocation = async () => {
    setError('');
    setLocating(true);
    try {
      const address = await locateCurrentAddress({ lang: english ? 'en' : 'vi' });
      setForm((f) => ({ ...f, address }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLocating(false);
    }
  };

  const validate = () => {
    if (!/^[\p{L}]+(?: [\p{L}]+)*$/u.test(form.fullName)) return 'Họ tên cần từ 2 ký tự, chỉ gồm chữ cái và một khoảng trắng giữa các từ.';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/.test(form.username)) return 'Tên đăng nhập 3–40 ký tự, không có khoảng trắng.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return 'Email không đúng định dạng.';
    if (!/^(?:\+84|0)(?:3|5|7|8|9)\d{8}$/.test(form.phone)) return 'Số điện thoại Việt Nam không đúng định dạng.';
    if (form.password.length < 8 || !/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password) || !/\d/.test(form.password)) return 'Mật khẩu cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số.';
    return '';
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const invalid = validate();
    if (invalid) { setError(invalid); return; }
    setLoading(true);
    try {
      await register({ ...form, email: form.email.trim(), phone: form.phone.trim(), address: form.address.trim() || undefined });
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell auth-shell-refined">
      <aside className="auth-side auth-side-refined">
        <div className="auth-photo auth-photo-register" aria-hidden="true" />
        <div className="auth-photo-overlay" aria-hidden="true" />
        <Link to="/" className="auth-side-logo">
          <BrandLogo height={54} />
        </Link>
        <div className="auth-side-copy">
          <span className="auth-kicker">{english ? 'NĂM THÁNG MEMBERS' : 'THÀNH VIÊN NĂM THÁNG'}</span>
          <h2>{english ? <>Every visit,<br />another memory.</> : <>Mỗi lần ghé quán,<br />thêm một điều để nhớ.</>}</h2>
          <p>{english ? 'Create an account to earn points from your first drink, receive member offers and save your favourite orders.' : 'Tạo tài khoản để tích điểm từ ly đầu tiên, nhận ưu đãi thành viên và lưu lại những đơn hàng bạn yêu thích.'}</p>
          <div className="auth-side-note"><ShieldCheck size={17} /><span>{english ? 'Your information is always protected.' : 'Thông tin của bạn luôn được bảo vệ.'}</span></div>
        </div>
      </aside>
      <main className="auth-form-wrap auth-form-wrap-refined">
        <form className="auth-form auth-register-form" onSubmit={submit}>
          <Link to="/" className="auth-form-logo">
            <BrandLogo height={48} />
          </Link>
          <span className="auth-kicker auth-kicker-form">{english ? 'JOIN NĂM THÁNG' : 'GIA NHẬP NĂM THÁNG'}</span>
          <h1>{english ? 'Create account' : 'Tạo tài khoản'}</h1>
          <p className="sub">{english ? 'It only takes a minute to start your member experience.' : 'Chỉ mất một phút để bắt đầu trải nghiệm thành viên.'}</p>
          {error && <div className="form-error">{error}</div>}
          <div className="field">
            <label>{english ? 'Full name' : 'Họ và tên'}</label>
            <div className="auth-input"><UserRound size={18} /><input value={form.fullName} onChange={update('fullName')} placeholder="Nguyễn Minh Anh" required minLength={2} maxLength={80} autoFocus />{form.fullName && (
  <button type="button" className="input-clear-btn" onClick={() => update('fullName')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>{english ? 'Username' : 'Tên đăng nhập'}</label>
            <div className="auth-input"><UserRound size={18} /><input value={form.username} onChange={update('username')} placeholder={english ? 'e.g. minh_anh' : 'Ví dụ: minh_anh'} required minLength={3} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,39}" title="Không dùng khoảng trắng" />{form.username && (
  <button type="button" className="input-clear-btn" onClick={() => update('username')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>Email</label>
            <div className="auth-input"><Mail size={18} /><input type="email" value={form.email} onChange={update('email')} placeholder="tenban@email.com" required />{form.email && (
  <button type="button" className="input-clear-btn" onClick={() => update('email')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>{english ? 'Phone number' : 'Số điện thoại'}</label>
            <div className="auth-input"><Phone size={18} /><input type="tel" value={form.phone} onChange={update('phone')} placeholder="0901234567" required pattern="(?:\\+84|0)(?:3|5|7|8|9)[0-9]{8}" title="Nhập số điện thoại Việt Nam, ví dụ 0901234567" />{form.phone && (
  <button type="button" className="input-clear-btn" onClick={() => update('phone')({ target: { value: '' } })} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>{english ? 'Password' : 'Mật khẩu'}</label>
            <div className="auth-input"><LockKeyhole size={18} /><input type="password" value={form.password} onChange={update('password')} placeholder={english ? '8+ chars, upper/lowercase and number' : '8+ ký tự, chữ hoa, chữ thường và số'} required minLength={8} />{form.password && (
  <button type="button" className="input-clear-btn" onClick={() => update('password')({ target: { value: '' } })} aria-label="Xóa mật khẩu" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div>
          </div>
          <div className="field">
            <label>{english ? 'Delivery address' : 'Địa chỉ giao hàng'} <span className="field-optional">{english ? '(optional)' : '(tuỳ chọn)'}</span></label>
            <div className="auth-input auth-input-address">
              <MapPin size={18} />
              <textarea
                rows={2}
                value={form.address}
                onChange={update('address')}
                placeholder={english ? 'House number, street, ward/commune...' : 'Số nhà, đường, phường/xã...'}
                maxLength={500}
              />{form.address && (
  <button type="button" className="input-clear-btn" style={{ alignSelf: 'flex-start', marginTop: 2 }} onClick={() => update('address')({ target: { value: '' } })} aria-label="Xóa địa chỉ" tabIndex={-1}>
    <X size={13} />
  </button>
)}
            </div>
            <button type="button" className="auth-location-btn" onClick={handleUseCurrentLocation} disabled={locating}>
              {locating ? <LoaderCircle size={15} className="spin" /> : <LocateFixed size={15} />}
              {locating ? (english ? 'Detecting your location...' : 'Đang xác định vị trí...') : (english ? 'Use my current location' : 'Dùng vị trí hiện tại')}
            </button>
            <p className="field-hint">{english ? "We'll use this to deliver your order — you can also add it later." : 'Quán dùng địa chỉ này để giao hàng — bạn có thể bổ sung sau nếu chưa sẵn sàng.'}</p>
          </div>
          <button className="primary" disabled={loading || warming}>
            {loading ? (english ? 'Creating account...' : 'Đang tạo tài khoản...') : warming ? (english ? 'Preparing secure connection...' : 'Đang kết nối máy chủ...') : <>{english ? 'Create account' : 'Tạo tài khoản'} <ArrowRight size={17} /></>}
          </button>
          <div className="auth-divider"><span>{english ? 'or continue with' : 'hoặc tiếp tục với'}</span></div>
          <div className="auth-social-grid">
            <button type="button" className="auth-social google" disabled={loading} onClick={() => socialLogin('Google')}><span className="social-mark">G</span> Google</button>
            <button type="button" className="auth-social facebook" disabled={loading} onClick={() => socialLogin('Facebook')}><span className="social-mark">f</span> Facebook</button>
          </div>
          <p className="form-hint">
            {english ? 'Already have an account?' : 'Đã có tài khoản?'} <Link className="link-btn" to="/dang-nhap">{english ? 'Sign in' : 'Đăng nhập'}</Link>
          </p>
        </form>
        <Link to="/" className="auth-back"><ChevronLeft size={16} /> {english ? 'Back to home' : 'Về trang chủ'}</Link>
      </main>
    </div>
  );
}
