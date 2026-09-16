import { Link } from 'react-router-dom';
import { ArrowRight, Gift, Sparkles, TicketPercent } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './discovery-pages.css';

const offers = [
  { badge: 'ƯU ĐÃI THÀNH VIÊN', title: 'Tích điểm cho từng lần ghé', text: 'Đăng nhập để nhận điểm sau mỗi đơn hàng và đổi ưu đãi theo mùa.', icon: Gift, tone: 'cream', destination: 'member' },
  { badge: 'ĐẶT TRƯỚC TRÊN WEB', title: 'Chọn bàn, chọn món thật nhẹ nhàng', text: 'Đặt bàn trước để quán chuẩn bị một góc ngồi phù hợp cho bạn.', icon: TicketPercent, tone: 'coffee', destination: '/dat-ban' },
  { badge: 'DÀNH CHO NHÓM BẠN', title: 'Thêm niềm vui cho cuộc hẹn', text: 'Các chương trình theo nhóm sẽ được cập nhật tại đây khi quán mở cửa.', icon: Sparkles, tone: 'peach', destination: '/menu' },
];

export default function Promotions() {
  const { user } = useAuth();
  const memberDestination = user ? '/tai-khoan' : '/dang-nhap';
  return <main className="discovery-page">
    <section className="discovery-hero offer-hero"><div><span>ƯU ĐÃI NĂM THÁNG</span><h1>Thêm một lý do để ghé lại.</h1><p>Những ưu đãi nhỏ dành cho các buổi học, cuộc hẹn và những lần bạn muốn tự thưởng cho mình.</p><Link to={memberDestination}>{user ? 'Tài khoản của tôi' : 'Đăng nhập để tham gia'} <ArrowRight size={17} /></Link></div></section>
    <section className="discovery-intro"><div><span>ĐẶC QUYỀN THÀNH VIÊN</span><h2>Ưu đãi vừa đủ, trải nghiệm trọn vẹn.</h2></div><p>Thông tin khuyến mãi luôn được công bố rõ ràng. Bạn chỉ cần đăng nhập để không bỏ lỡ điều hợp với mình.</p></section>
    <section className="offer-card-grid">{offers.map(({ icon: Icon, destination, ...offer }) => <article className={offer.tone} key={offer.title}><div className="offer-icon"><Icon size={23} /></div><span>{offer.badge}</span><h2>{offer.title}</h2><p>{offer.text}</p><Link to={destination === 'member' ? memberDestination : destination}>Khám phá <ArrowRight size={15} /></Link></article>)}</section>
  </main>;
}
