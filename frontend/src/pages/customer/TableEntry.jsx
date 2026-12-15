import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useCart } from '../../context/CartContext';
import Loading from '../../components/Loading';

/** Trang đích khi khách quét mã QR dán tại bàn: /ban/:code */
export default function TableEntry() {
  const { code } = useParams();
  const { setTableCode, setFulfillment } = useCart();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/tables/lookup/${encodeURIComponent(code)}`)
      .then((table) => {
        setTableCode(table.code);
        // Quét QR tại bàn luôn là đơn uống tại quán — ép về DINE_IN phòng khi thiết bị/trình duyệt
        // này vừa dùng để đặt mang về/giao hàng trước đó (fulfillment lưu ở localStorage).
        setFulfillment({ orderType: 'DINE_IN' });
        // Carry the explicit QR selection through Menu's context reconciliation,
        // page reloads and the sign-in redirect (guest/user carts are separate).
        navigate(`/menu?table=${encodeURIComponent(table.code)}`, { replace: true });
      })
      .catch(() => setError('Không tìm thấy bàn này. Vui lòng gọi nhân viên hỗ trợ.'));
  }, [code, navigate, setTableCode, setFulfillment]);

  if (error) return <p className="empty">{error}</p>;
  return <Loading label="Đang xác nhận bàn của bạn..." />;
}
