import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';

/**
 * Trang khách được VNPay chuyển hướng trình duyệt về sau khi thanh toán. Chỉ để hiển thị UI —
 * không tự tin vào query string trên URL (khách có thể tự sửa), nên gọi backend /payments/vnpay/verify
 * để kiểm chữ ký thật trước khi báo thành công. Xác nhận đáng tin cậy để bắt đầu làm đơn vẫn là
 * IPN phía backend (xem PaymentController), trang này chỉ là trải nghiệm hiển thị cho khách.
 */
export default function VnPayReturn() {
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState('loading'); // loading | success | fail
  const [orderCode, setOrderCode] = useState(null);

  useEffect(() => {
    const params = Object.fromEntries(new URLSearchParams(location.search));
    if (Object.keys(params).length === 0) {
      setState('fail');
      return;
    }
    api
      .get('/payments/vnpay/verify', params)
      .then((res) => {
        setOrderCode(res.orderCode || null);
        setState(res.valid && res.success ? 'success' : 'fail');
      })
      .catch(() => setState('fail'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trang trả về chỉ xác thực giao dịch; hóa đơn mới là nơi khách cần ở lại để xem món,
  // số tiền và tiến độ pha chế. Tự chuyển sau một nhịp ngắn để vẫn kịp đọc xác nhận.
  useEffect(() => {
    if (state !== 'success' || !orderCode) return undefined;
    const timer = window.setTimeout(() => {
      navigate(`/don-hang/${orderCode}`, { replace: true });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [state, orderCode, navigate]);

  return (
    <div className="menu-layout" style={{ justifyItems: 'center', textAlign: 'center', padding: '60px 16px' }}>
      <div className="panel" style={{ maxWidth: 420 }}>
        {state === 'loading' && (
          <>
            <Loader2 className="spin" size={36} />
            <h2 style={{ marginTop: 12 }}>Đang kiểm tra thanh toán...</h2>
          </>
        )}
        {state === 'success' && (
          <>
            <CheckCircle2 size={36} color="#2e7d32" />
            <h2 style={{ marginTop: 12 }}>Thanh toán VNPay thành công</h2>
            <p className="muted">Cảm ơn bạn! Đang mở hóa đơn và theo dõi đơn cho bạn.</p>
            {orderCode && (
              <Link className="btn dark" style={{ marginTop: 16, display: 'inline-flex' }} to={`/don-hang/${orderCode}`}>
                Xem hóa đơn ngay
              </Link>
            )}
          </>
        )}
        {state === 'fail' && (
          <>
            <XCircle size={36} color="#c62828" />
            <h2 style={{ marginTop: 12 }}>Thanh toán chưa thành công</h2>
            <p className="muted">Giao dịch bị huỷ hoặc thất bại. Bạn có thể quay lại giỏ hàng và thử lại.</p>
            <Link className="btn" style={{ marginTop: 16, display: 'inline-flex' }} to="/gio-hang">
              Quay lại giỏ hàng
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
