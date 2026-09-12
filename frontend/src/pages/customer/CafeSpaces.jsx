import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Coffee, Monitor, Users, Wifi } from 'lucide-react';
import './discovery-pages.css';

const spaces = [
  { icon: BookOpen, label: 'TẦNG 1–2', title: 'Góc học tập', text: 'Ánh sáng dịu, bàn đôi, ổ cắm gần tay và kệ sách nhỏ để bạn tập trung lâu hơn.', image: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=900&q=82' },
  { icon: Monitor, label: 'TẦNG 3–4', title: 'Không gian làm việc', text: 'Bàn dài, phone booth và khu họp nhóm gọn gàng cho những ngày chạy deadline.', image: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=82' },
  { icon: Users, label: 'TẦNG 5–6', title: 'Khu gặp gỡ', text: 'Sofa ấm, cửa sổ rộng và sân thượng cho những cuộc trò chuyện không vội.', image: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=900&q=82' },
];

export default function CafeSpaces() {
  return <main className="discovery-page">
    <section className="discovery-hero space-hero"><div><span>KHÔNG GIAN NĂM THÁNG</span><h1>Mỗi tầng, một nhịp riêng.</h1><p>Từ góc học bài yên tĩnh đến khoảng bàn hẹn hò đầy nắng — hãy chọn nơi hợp với cuộc gặp của bạn.</p><Link to="/dat-ban">Xem sơ đồ bàn <ArrowRight size={17} /></Link></div></section>
    <section className="discovery-intro"><div><span>06 TẦNG · 03 TRẢI NGHIỆM</span><h2>Một quán cà phê dành cho nhiều cách ở lại.</h2></div><p>Không gian được chia theo nhu cầu để bạn luôn tìm được chiếc bàn phù hợp: học tập, làm việc hoặc gặp gỡ.</p></section>
    <section className="space-card-grid">{spaces.map(({ icon: Icon, ...space }) => <article key={space.title}><img src={space.image} alt={space.title} /><div className="space-card-copy"><Icon size={20} /><span>{space.label}</span><h2>{space.title}</h2><p>{space.text}</p></div></article>)}</section>
    <section className="space-features"><div><Wifi size={19} /><b>Wifi ổn định</b><span>Phù hợp học và làm việc</span></div><div><Coffee size={19} /><b>Phục vụ tại bàn</b><span>Gọi món ngay tại chỗ</span></div><div><Users size={19} /><b>Đặt bàn trước</b><span>Chọn đúng góc bạn thích</span></div></section>
  </main>;
}

