import { ChevronLeft, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';

export default function ForgotPassword() {
  return (
    <div className="auth-shell auth-shell-refined">
      <aside className="auth-side auth-side-refined">
        <div className="auth-photo" aria-hidden="true" />
        <div className="auth-photo-overlay" aria-hidden="true" />
        <Link to="/" className="auth-side-logo"><BrandLogo height={54} /></Link>
        <div className="auth-side-copy"><span className="auth-kicker">NĂM THÁNG MEMBERS</span><h2>Đừng để một mật khẩu<br />làm lỡ cuộc hẹn.</h2><p>Nhập email tài khoản để nhận hướng dẫn đặt lại mật khẩu.</p></div>
      </aside>
      <main className="auth-form-wrap auth-form-wrap-refined">
        <Link to="/dang-nhap" className="auth-back"><ChevronLeft size={17} /> Quay lại đăng nhập</Link>
        <section className="auth-form auth-forgot-panel">
          <Link to="/" className="auth-form-logo"><BrandLogo height={48} /></Link>
          <h1>Quên mật khẩu?</h1>
          <p className="sub">Nhập email đã đăng ký. Chúng tôi sẽ gửi đường dẫn đặt lại mật khẩu khi dịch vụ email của quán được kích hoạt.</p>
          <label className="field"><span>Email tài khoản</span><div className="auth-input"><Mail size={18} /><input type="email" placeholder="ban@email.com" disabled /></div></label>
          <button className="primary" disabled>Gửi hướng dẫn qua email</button>
          <p className="form-hint">Cần hỗ trợ ngay? Vui lòng liên hệ trực tiếp nhân viên Năm Tháng Coffee.</p>
        </section>
      </main>
    </div>
  );
}
