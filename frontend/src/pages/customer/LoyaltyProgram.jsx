import { ArrowRight, Gift, Sparkles, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { discountForPoints, formatDateTime, formatVnd } from '../../lib/format';

const REWARDS = [100, 200, 300];

export default function LoyaltyProgram() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    Promise.all([api.get('/loyalty/me'), api.get('/loyalty/me/history')])
      .then(([nextBalance, nextHistory]) => {
        setBalance(nextBalance);
        setHistory(nextHistory);
      })
      .catch(() => setError('Điểm đang được đồng bộ. Vui lòng thử lại trong giây lát.'));
  };

  useEffect(load, []);

  if (!balance && !error) return <Loading />;

  if (error) {
    return <section className="loyalty-program"><div className="loyalty-load-error"><Gift size={28} /><h1>Điểm Năm Tháng</h1><p>{error}</p><button className="btn dark" onClick={load}>Tải lại điểm</button></div></section>;
  }

  return (
    <section className="loyalty-program">
      <div className="loyalty-program-hero">
        <span><Sparkles size={15} /> THÀNH VIÊN NĂM THÁNG</span>
        <h1>Điểm của {user?.fullName?.split(' ').slice(-1)[0] || 'bạn'}</h1>
        <div className="loyalty-program-total"><b>{Number(balance.points || 0).toLocaleString('vi-VN')}</b><small>điểm hiện có</small></div>
        <p>Quà chào mừng 50 điểm được tặng một lần. Mỗi 10.000đ chi tiêu, bạn nhận thêm 1 điểm.</p>
      </div>

      <div className="loyalty-program-content">
        <div>
          <div className="loyalty-section-heading"><div><span>ĐỔI ƯU ĐÃI</span><h2>Chọn phần thưởng</h2></div><Ticket size={22} /></div>
          <p className="muted">Chọn ưu đãi trước, rồi dùng điểm trực tiếp khi thanh toán đơn hàng. Điểm chỉ bị trừ khi đơn được tạo thành công.</p>
          <div className="loyalty-program-rewards">
            {REWARDS.map((points) => {
              const available = balance.points >= points;
              return (
                <article className={!available ? 'is-locked' : ''} key={points}>
                  <Gift size={19} />
                  <div><b>{points} điểm</b><span>Giảm {formatVnd(discountForPoints(points))}</span></div>
                  <button className="btn dark" disabled={!available} onClick={() => navigate(`/thanh-toan?doi-diem=${points}`)}>
                    {available ? <><span>Chọn đổi</span><ArrowRight size={15} /></> : 'Chưa đủ điểm'}
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        <aside className="loyalty-program-history">
          <div className="loyalty-section-heading"><div><span>NHẬT KÝ ĐIỂM</span><h2>Gần đây</h2></div></div>
          {history.length === 0 ? <p className="muted">Bạn vừa nhận quà chào mừng. Hoàn tất đơn đầu tiên để tích thêm điểm nhé.</p> : history.slice(0, 6).map((entry) => (
            <div className="loyalty-history-item" key={entry.id}>
              <div><b>{entry.reason === 'WELCOME_BONUS' ? 'Quà chào mừng' : entry.reason === 'EARN_ORDER' ? 'Tích điểm từ đơn hàng' : entry.reason === 'REDEEM_DISCOUNT' ? 'Đổi ưu đãi' : 'Điều chỉnh điểm'}</b><small>{formatDateTime(entry.createdAt)}</small></div>
              <strong className={entry.points > 0 ? 'ok' : 'warning'}>{entry.points > 0 ? '+' : ''}{entry.points}</strong>
            </div>
          ))}
        </aside>
      </div>
    </section>
  );
}
