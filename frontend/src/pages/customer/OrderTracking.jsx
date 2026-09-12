import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, Circle, Coffee, Gift } from 'lucide-react';
import { api } from '../../lib/api';
import { useRealtime } from '../../lib/ws';
import { formatVnd, STATUS_LABEL, ORDER_TYPE_LABEL, pointsForOrderTotal } from '../../lib/format';
import Loading from '../../components/Loading';

const STEPS = ['CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED'];

export default function OrderTracking() {
  const { code } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .get(`/orders/track/${encodeURIComponent(code)}`)
      .then(setOrder)
      .catch(() => setError('Không tìm thấy đơn hàng này.'));
  }, [code]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
  }, [load]);

  useRealtime('/topic/orders', (payload) => {
    if (payload?.code === code) setOrder(payload);
  });

  if (error) return <p className="empty">{error}</p>;
  if (!order) return <Loading />;

  const stepIndex = order.status === 'CANCELLED' ? -1 : STEPS.indexOf(order.status);

  return (
    <div>
      <div className="section-head">
        <h2>Đơn #{order.code}</h2>
        <Link className="link-btn" to="/menu">
          Đặt thêm món
        </Link>
      </div>

      <div className="panel">
        <div className="tracking">
          <Coffee size={22} />
          <div>
            <small>{order.table ? 'Bàn' : 'Hình thức nhận'}</small>
            <b>{order.table ? order.table.name || order.table.code : ORDER_TYPE_LABEL[order.orderType] || order.orderType}</b>
          </div>
          <span className={`status-pill ${order.status}`}>{STATUS_LABEL[order.status]}</span>
        </div>
        {!order.table && order.deliveryAddress && (
          <p className="muted" style={{ marginTop: 10 }}>Giao tới: {order.deliveryAddress}</p>
        )}

        {order.status === 'CANCELLED' ? (
          <p className="warning" style={{ marginTop: 16 }}>
            Đơn hàng này đã bị huỷ.
          </p>
        ) : (
          <div className="grid-2" style={{ gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`, marginTop: 24 }}>
            {STEPS.map((step, idx) => (
              <div key={step} className="center">
                {idx <= stepIndex ? <CheckCircle2 size={22} color="#287156" /> : <Circle size={22} color="#d8cfc4" />}
                <p style={{ fontSize: 11, marginTop: 6 }}>{STATUS_LABEL[step]}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Chi tiết đơn</h2>
        {order.items.map((i) => (
          <div className="order-line" key={i.id}>
            <span>
              {i.quantity} × {i.productName} {i.size ? `(${i.size})` : ''} {i.toppings ? `+ ${i.toppings}` : ''}
            </span>
            <span>{formatVnd(i.lineTotal)}</span>
          </div>
        ))}
        <div className="total" style={{ marginTop: 10 }}>
          <span>Tạm tính</span>
          <b>{formatVnd(order.subtotal)}</b>
        </div>
        {Number(order.discount) > 0 && (
          <div className="total">
            <span>Khuyến mãi</span>
            <b>-{formatVnd(order.discount)}</b>
          </div>
        )}
        {Number(order.loyaltyDiscount) > 0 && (
          <div className="total">
            <span>Điểm tích luỹ ({order.loyaltyPointsUsed} điểm)</span>
            <b>-{formatVnd(order.loyaltyDiscount)}</b>
          </div>
        )}
        <div className="total">
          <span>Thành tiền</span>
          <b>{formatVnd(order.total)}</b>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Thanh toán: {order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}
        </p>
        {order.customer && (
          <p className="loyalty-earn-hint" style={{ marginTop: 10 }}>
            <Gift size={12} />
            {order.status === 'COMPLETED'
              ? `Bạn đã được cộng ${pointsForOrderTotal(order.total)} điểm tích luỹ từ đơn này`
              : `Dự kiến nhận ${pointsForOrderTotal(order.total)} điểm tích luỹ khi đơn hoàn tất`}
          </p>
        )}
      </div>
    </div>
  );
}
