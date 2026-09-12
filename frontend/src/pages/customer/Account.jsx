import { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Gift, LogOut, User as UserIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateTime, formatVnd, discountForPoints, POINTS_PER_DISCOUNT_UNIT } from '../../lib/format';
import Loading from '../../components/Loading';

export default function Account() {
  const { user, logout } = useAuth();
  const { push } = useToast();
  const [loyalty, setLoyalty] = useState(null);
  const [history, setHistory] = useState([]);
  const [redeemAmount, setRedeemAmount] = useState(POINTS_PER_DISCOUNT_UNIT);

  const load = () => {
    api.get('/loyalty/me').then(setLoyalty).catch(() => {});
    api.get('/loyalty/me/history').then(setHistory).catch(() => {});
  };

  useEffect(load, []);

  const redeem = async () => {
    try {
      const balance = await api.post(`/loyalty/me/redeem?points=${redeemAmount}`);
      setLoyalty(balance);
      push('Đã đổi điểm thành công', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể đổi điểm', 'error');
    }
  };

  if (user?.role !== 'CUSTOMER') {
    return <div className="admin-grid"><div className="panel"><h2><UserIcon size={18} /> Thông tin tài khoản</h2><div className="row"><div className="grow"><b>{user?.fullName}</b><small>{user?.email}</small><small>Tên đăng nhập: {user?.username || 'Chưa cập nhật'}</small></div></div><button className="btn danger" style={{ marginTop: 14 }} onClick={logout}><LogOut size={14} /> Đăng xuất</button></div></div>;
  }

  if (!loyalty) return <Loading />;

  return (
    <div className="admin-grid">
      <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        <div className="panel">
          <h2>
            <UserIcon size={18} /> Thông tin tài khoản
          </h2>
          <div className="row">
            <div className="grow">
              <b>{user.fullName}</b>
              <small>{user.email}</small>
            </div>
          </div>
          <button className="btn danger" style={{ marginTop: 14 }} onClick={logout}>
            <LogOut size={14} /> Đăng xuất
          </button>
        </div>

        <div className="panel">
          <h2>Lịch sử điểm</h2>
          {history.length === 0 ? (
            <p className="empty">Chưa có giao dịch điểm nào.</p>
          ) : (
            history.slice(0, 8).map((h) => (
              <div className={`loyalty-history-item ${h.points > 0 ? 'earn' : 'redeem'}`} key={h.id}>
                <span className="reason-icon">{h.points > 0 ? <ArrowUpCircle size={15} /> : <ArrowDownCircle size={15} />}</span>
                <div className="grow">
                  <span>{h.reason === 'EARN_ORDER' ? 'Tích điểm từ đơn hàng' : h.reason === 'REDEEM_DISCOUNT' ? 'Đổi điểm giảm giá' : 'Điều chỉnh'}</span>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>{formatDateTime(h.createdAt)}</small>
                </div>
                <b className={h.points > 0 ? 'ok' : 'warning'}>
                  {h.points > 0 ? '+' : ''}
                  {h.points}
                </b>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel loyalty-card">
        <h2>
          <Gift size={18} /> Điểm tích luỹ
        </h2>
        <div className="loyalty-points-figure">
          <b>{loyalty.points.toLocaleString('vi-VN')}</b>
          <span>điểm hiện có</span>
        </div>
        <p className="muted">Quy đổi được {formatVnd(loyalty.redeemableDiscount)} — cứ mỗi 10.000đ chi tiêu bạn nhận 1 điểm.</p>
        <div className="loyalty-redeem-row">
          <input
            type="number"
            min={POINTS_PER_DISCOUNT_UNIT}
            step={POINTS_PER_DISCOUNT_UNIT}
            value={redeemAmount}
            onChange={(e) => setRedeemAmount(Number(e.target.value))}
          />
          <button onClick={redeem} disabled={loyalty.points < redeemAmount}>
            Đổi lấy {formatVnd(discountForPoints(redeemAmount))}
          </button>
        </div>
        <p className="muted" style={{ marginTop: 14, fontSize: 11.5 }}>
          Mẹo: dùng điểm ngay khi đặt món ở trang thanh toán để được giảm giá trực tiếp trên đơn.
        </p>
      </div>
    </div>
  );
}
