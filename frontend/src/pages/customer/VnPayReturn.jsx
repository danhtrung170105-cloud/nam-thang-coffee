import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, CircleAlert, Loader2, ReceiptText, ShoppingBag, XCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import './payment-return.css';

/**
 * Trang khách được VNPay chuyển hướng trình duyệt về sau khi thanh toán. Chỉ để hiển thị UI —
 * không tự tin vào query string trên URL (khách có thể tự sửa), nên gọi backend /payments/vnpay/verify
 * để kiểm chữ ký thật trước khi báo thành công. Xác nhận đáng tin cậy để bắt đầu làm đơn vẫn là
 * IPN phía backend (xem PaymentController), trang này chỉ là trải nghiệm hiển thị cho khách.
 */
export default function VnPayReturn() {
  const location = useLocation();
  const navigate = useNavigate();
  const { restoreItems, setFulfillment } = useCart();
  const { user } = useAuth();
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
        // Giao dịch bị hủy có chữ ký hợp lệ: phục hồi đúng snapshot giỏ của tài khoản,
        // không để khách phải chọn lại toàn bộ món.
        if (res.valid && !res.success && res.orderCode) {
          const storage = user?.id ? localStorage : sessionStorage;
          const key = `namthang.pending-online-payment.${user?.id || 'guest'}`;
          try {
            const snapshot = JSON.parse(storage.getItem(key) || 'null');
            if (snapshot?.orderCode === res.orderCode && Array.isArray(snapshot.items)) {
              restoreItems(snapshot.items);
              setFulfillment(snapshot.fulfillment || {});
              storage.removeItem(key);
            }
          } catch {
            // Không làm thay đổi kết quả thanh toán chỉ vì trình duyệt chặn local storage.
          }
        }
      })
      .catch(() => setState('fail'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, restoreItems, setFulfillment, user?.id]);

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
    <main className={`payment-return-page ${state}`}>
      <section className="payment-return-card">
        <div className="payment-return-brand"><ReceiptText size={18} /><span>NĂM THÁNG COFFEE</span></div>
        {state === 'loading' && (
          <div className="payment-return-loading"><Loader2 className="spin" size={32} /><h1>Đang kiểm tra giao dịch</h1><p>Vui lòng giữ nguyên trang trong giây lát.</p></div>
        )}
        {state === 'success' && (
          <div className="payment-return-content">
            <span className="payment-return-icon success"><CheckCircle2 size={34} /></span>
            <span className="payment-return-kicker">GIAO DỊCH ĐÃ XÁC NHẬN</span>
            <h1>Thanh toán thành công</h1>
            <p>VNPay đã xác nhận giao dịch. Quán đang chuẩn bị đơn của bạn.</p>
            {orderCode && (
              <div className="payment-return-order"><span>Mã đơn hàng</span><b>#{orderCode}</b></div>
            )}
            {orderCode && (
              <Link className="payment-return-primary" to={`/don-hang/${orderCode}`}>
                Xem hóa đơn <ArrowRight size={17} />
              </Link>
            )}
          </div>
        )}
        {state === 'fail' && (
          <div className="payment-return-content">
            <span className="payment-return-icon fail"><XCircle size={34} /></span>
            <span className="payment-return-kicker">GIAO DỊCH CHƯA HOÀN TẤT</span>
            <h1>Thanh toán chưa thành công</h1>
            <p>Giao dịch đã bị hủy hoặc chưa được xác nhận. Các món của bạn vẫn được giữ trong giỏ hàng.</p>
            {orderCode && <div className="payment-return-order"><span>Mã giao dịch</span><b>#{orderCode}</b></div>}
            <div className="payment-return-help"><CircleAlert size={16} /><span>Bạn có thể chọn lại phương thức thanh toán ở bước tiếp theo.</span></div>
            <Link className="payment-return-primary" to="/gio-hang">
              <ShoppingBag size={17} /> Quay lại giỏ hàng
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
