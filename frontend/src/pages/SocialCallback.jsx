import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Loading from '../components/Loading';

export default function SocialCallback() {
  const { acceptSocialSession } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname);
    if (params.has('error')) { setError(params.get('error')); return; }
    const ticket = params.get('ticket');
    if (!ticket) { setError('Phiên đăng nhập không hợp lệ. Vui lòng thử lại.'); return; }
    api.post('/auth/social/exchange', { ticket }).then((session) => {
      acceptSocialSession(session);
      const target = sessionStorage.getItem('namthang.social-return') || '/';
      sessionStorage.removeItem('namthang.social-return');
      navigate(target.startsWith('/') && !target.startsWith('//') && !target.includes('\\') ? target : '/', { replace: true });
    }).catch((err) => setError(err.message || 'Đăng nhập chưa hoàn tất. Vui lòng thử lại.'));
  }, [acceptSocialSession, navigate]);
  return <main className="auth-form-wrap"><section className="auth-form">
    <h1>Đăng nhập tài khoản</h1>
    {error ? <><p className="form-error" role="alert">{error}</p><Link className="btn dark" to="/dang-nhap">Về trang đăng nhập</Link></> : <Loading label="Đang hoàn tất đăng nhập…" />}
  </section></main>;
}
