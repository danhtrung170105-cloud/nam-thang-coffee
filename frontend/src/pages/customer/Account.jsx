import { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Gift, LogOut, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime, formatVnd } from '../../lib/format';
import Loading from '../../components/Loading';
import AddressBook from '../../components/AddressBook';
import { useLanguage } from '../../lib/useLanguage';

export default function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loyalty, setLoyalty] = useState(null);
  const [history, setHistory] = useState([]);
  const english = useLanguage() === 'en';

  const load = () => {
    api.get('/loyalty/me').then(setLoyalty).catch(() => {});
    api.get('/loyalty/me/history').then(setHistory).catch(() => {});
  };

  useEffect(load, []);

  if (!loyalty) return <Loading />;

  return (
    <div className="admin-grid">
      <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        <div className="panel">
          <h2>
            <UserIcon size={18} /> {english ? 'Account information' : 'Thông tin tài khoản'}
          </h2>
          <div className="row">
            <div className="grow">
              <b>{user.fullName}</b>
              <small>{user.email}</small>
            </div>
          </div>
          <button className="btn danger" style={{ marginTop: 14 }} onClick={logout}>
            <LogOut size={14} /> {english ? 'Sign out' : 'Đăng xuất'}
          </button>
        </div>

        <AddressBook />

        <div className="panel">
          <h2>{english ? 'Points history' : 'Lịch sử điểm'}</h2>
          {history.length === 0 ? (
            <p className="empty">{english ? 'There are no point transactions yet.' : 'Chưa có giao dịch điểm nào.'}</p>
          ) : (
            history.slice(0, 8).map((h) => (
              <div className={`loyalty-history-item ${h.points > 0 ? 'earn' : 'redeem'}`} key={h.id}>
                <span className="reason-icon">{h.points > 0 ? <ArrowUpCircle size={15} /> : <ArrowDownCircle size={15} />}</span>
                <div className="grow">
                  <span>{h.reason === 'EARN_ORDER' ? (english ? 'Points from order' : 'Tích điểm từ đơn hàng') : h.reason === 'REDEEM_DISCOUNT' ? (english ? 'Points redeemed' : 'Đổi điểm giảm giá') : (english ? 'Adjustment' : 'Điều chỉnh')}</span>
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
          <Gift size={18} /> {english ? 'Reward points' : 'Điểm tích luỹ'}
        </h2>
        <div className="loyalty-points-figure">
          <b>{loyalty.points.toLocaleString('vi-VN')}</b>
          <span>{english ? 'available points' : 'điểm hiện có'}</span>
        </div>
        <p className="muted">{english ? 'Earn 1 point for every 10,000 VND spent. Redeem 100 points for 10,000 VND off an order.' : 'Cứ mỗi 10.000đ chi tiêu bạn nhận 1 điểm. 100 điểm đổi được 10.000đ giảm trực tiếp trên đơn.'}</p>
        <div className="loyalty-reward-options account-rewards">
          {[100, 200, 300].map((points) => (
            <div key={points} className={loyalty.points >= points ? '' : 'disabled'}>
              <b>{points} {english ? 'points' : 'điểm'}</b><span>{english ? `Save ${formatVnd((points / 100) * 10000)}` : `Giảm ${formatVnd((points / 100) * 10000)}`}</span>
            </div>
          ))}
        </div>
        <button className="btn" style={{ marginTop: 14 }} onClick={() => navigate('/thanh-toan')}>
          {english ? 'Use points at checkout' : 'Dùng điểm khi đặt món'}
        </button>
        <p className="muted" style={{ marginTop: 14, fontSize: 11.5 }}>
          {english ? 'Points are deducted only after your order is created successfully; no separate discount code needs to be kept.' : 'Điểm chỉ được trừ lúc bạn xác nhận đơn thành công, không tạo mã giảm giá rời có thể bị thất lạc.'}
        </p>
      </div>
    </div>
  );
}
