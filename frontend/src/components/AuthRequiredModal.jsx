import { useNavigate } from 'react-router-dom';
import { LockKeyhole, X } from 'lucide-react';
import { useLanguage } from '../lib/useLanguage';
import './auth-required-modal.css';

// Hiện khi khách CHƯA đăng nhập bấm một hành động "đặt" (thêm vào giỏ, mua ngay...).
// Khách vãng lai vẫn xem được toàn bộ thực đơn bình thường — chỉ chặn đúng lúc họ thật
// sự thao tác đặt món, và dẫn thẳng sang đăng ký/đăng nhập thay vì chặn im lặng.
export default function AuthRequiredModal({ onClose, title, message, returnTo }) {
  const navigate = useNavigate();
  const english = useLanguage() === 'en';
  const from = returnTo ? { state: { from: { pathname: returnTo } } } : undefined;

  const goRegister = () => { onClose?.(); navigate('/dang-ky', from); };
  const goLogin = () => { onClose?.(); navigate('/dang-nhap', from); };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal auth-required-modal" role="dialog" aria-modal="true" aria-labelledby="auth-required-title" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="round auth-required-close" onClick={onClose} aria-label={english ? 'Close' : 'Đóng'}>
          <X size={16} />
        </button>
        <div className="auth-required-icon" aria-hidden="true">
          <LockKeyhole size={22} />
        </div>
        <span className="auth-required-kicker">{english ? 'ACCOUNT REQUIRED' : 'CẦN CÓ TÀI KHOẢN'}</span>
        <h2 id="auth-required-title">{title || (english ? 'Sign up to order' : 'Đăng ký để đặt món')}</h2>
        <p>{message || (english
          ? 'Create a free Năm Tháng account to order, save a delivery address and track your orders.'
          : 'Tạo tài khoản Năm Tháng miễn phí để đặt món, lưu địa chỉ giao hàng và theo dõi đơn hàng của bạn.')}</p>
        <div className="auth-required-actions">
          <button type="button" className="primary" onClick={goRegister}>
            {english ? 'Create account' : 'Đăng ký ngay'}
          </button>
          <button type="button" className="secondary" onClick={goLogin}>
            {english ? 'I already have an account' : 'Tôi đã có tài khoản'}
          </button>
        </div>
      </div>
    </div>
  );
}
