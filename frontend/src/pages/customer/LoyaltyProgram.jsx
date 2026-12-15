import { ArrowRight, Gift, Sparkles, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { discountForPoints, formatDateTime, formatVnd } from '../../lib/format';
import { useLanguage } from '../../lib/useLanguage';

const REWARDS = [100, 200, 300];

export default function LoyaltyProgram() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const english = useLanguage() === 'en';

  const load = () => {
    setError('');
    // Số dư là phần quan trọng nhất. Nếu nhật ký tạm thời lỗi, vẫn hiển thị được
    // điểm hiện có thay vì biến toàn bộ trang thành màn hình lỗi.
    api.get('/loyalty/me')
      .then((nextBalance) => {
        setBalance(nextBalance);
        // Header và các màn hình khác cùng nhận số dư vừa tải, không để mỗi nơi
        // giữ một bản cũ sau khi khách đổi điểm.
        window.dispatchEvent(new Event('namthang-loyalty-change'));
        return api.get('/loyalty/me/history')
          .then(setHistory)
          .catch(() => setHistory([]));
      })
      .catch(() => setError(english ? 'We could not load your points right now. Please try again.' : 'Chưa thể tải điểm lúc này. Vui lòng thử lại.'));
  };

  useEffect(load, []);

  if (!balance && !error) return <Loading />;

  if (error) {
    return <section className="loyalty-program"><div className="loyalty-load-error"><Gift size={28} /><h1>{english ? 'Năm Tháng points' : 'Điểm Năm Tháng'}</h1><p>{error}</p><button className="btn dark" onClick={load}>{english ? 'Reload points' : 'Tải lại điểm'}</button></div></section>;
  }

  return (
    <section className="loyalty-program">
      <div className="loyalty-program-hero">
        <span><Sparkles size={15} /> {english ? 'NĂM THÁNG MEMBER' : 'THÀNH VIÊN NĂM THÁNG'}</span>
        <h1>{english ? `${user?.fullName || 'Your'} points` : `Điểm của ${user?.fullName?.split(' ').slice(-1)[0] || 'bạn'}`}</h1>
        <div className="loyalty-program-total"><b>{Number(balance.points || 0).toLocaleString(english ? 'en-US' : 'vi-VN')}</b><small>{english ? 'available points' : 'điểm hiện có'}</small></div>
        <p>{english ? 'A 50-point welcome gift is granted once. Earn 1 point for every 10,000 VND spent.' : 'Quà chào mừng 50 điểm được tặng một lần. Mỗi 10.000đ chi tiêu, bạn nhận thêm 1 điểm.'}</p>
      </div>

      <div className="loyalty-program-content">
        <div>
          <div className="loyalty-section-heading"><div><span>{english ? 'REDEEM REWARDS' : 'ĐỔI ƯU ĐÃI'}</span><h2>{english ? 'Choose a reward' : 'Chọn phần thưởng'}</h2></div><Ticket size={22} /></div>
          <p className="muted">{english ? 'Choose a reward first, then apply points at checkout. Points are deducted only after an order is successfully created.' : 'Chọn ưu đãi trước, rồi dùng điểm trực tiếp khi thanh toán đơn hàng. Điểm chỉ bị trừ khi đơn được tạo thành công.'}</p>
          <div className="loyalty-program-rewards">
            {REWARDS.map((points) => {
              const available = balance.points >= points;
              return (
                <article className={!available ? 'is-locked' : ''} key={points}>
                  <Gift size={19} />
                  <div><b>{points} {english ? 'points' : 'điểm'}</b><span>{english ? `Save ${formatVnd(discountForPoints(points))}` : `Giảm ${formatVnd(discountForPoints(points))}`}</span></div>
                  <button className="btn reward-redeem" disabled={!available} onClick={() => navigate(`/thanh-toan?doi-diem=${points}`)}>
                    {available ? <><span>{english ? 'Redeem' : 'Chọn đổi'}</span><ArrowRight size={15} /></> : (english ? 'Not enough points' : 'Chưa đủ điểm')}
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        <aside className="loyalty-program-history">
          <div className="loyalty-section-heading"><div><span>{english ? 'POINT HISTORY' : 'NHẬT KÝ ĐIỂM'}</span><h2>{english ? 'Recent activity' : 'Gần đây'}</h2></div></div>
          {history.length === 0 ? <p className="muted">{english ? 'You have received your welcome gift. Complete your first order to earn more points.' : 'Bạn vừa nhận quà chào mừng. Hoàn tất đơn đầu tiên để tích thêm điểm nhé.'}</p> : history.slice(0, 6).map((entry) => (
            <div className="loyalty-history-item" key={entry.id}>
              <div><b>{entry.reason === 'WELCOME_BONUS' ? (english ? 'Welcome gift' : 'Quà chào mừng') : entry.reason === 'EARN_ORDER' ? (english ? 'Points from order' : 'Tích điểm từ đơn hàng') : entry.reason === 'REDEEM_DISCOUNT' ? (english ? 'Reward redeemed' : 'Đổi ưu đãi') : entry.reason === 'REFUND_REDEEM' ? (english ? 'Points returned for cancelled order' : 'Hoàn điểm do hủy đơn') : (english ? 'Points adjustment' : 'Điều chỉnh điểm')}</b><small>{formatDateTime(entry.createdAt)}</small></div>
              <strong className={entry.points > 0 ? 'ok' : 'warning'}>{entry.points > 0 ? '+' : ''}{entry.points}</strong>
            </div>
          ))}
        </aside>
      </div>
    </section>
  );
}
