import { Clock3, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';
import './footer-clean.css';

const STORE_MAP_URL = 'https://maps.app.goo.gl/A19ZzwSTheV59aHJ8';
const STORE_ADDRESS = '12 ngõ 298 Cầu Diễn, phường Minh Khai, quận Bắc Từ Liêm, Hà Nội';
const STORE_MAP_EMBED_URL = 'https://www.google.com/maps?q=12%20ng%C3%B5%20298%20C%E1%BA%A7u%20Di%E1%BB%85n%2C%20H%C3%A0%20N%E1%BB%99i&z=16&output=embed';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <section className="footer-brand">
          <div className="footer-logo">
            <BrandLogo height={80} />
            <div className="footer-wordmark"><b>Năm Tháng</b><span>COFFEE &amp; STORIES</span></div>
          </div>
          <p>Một chỗ ngồi cho những cuộc trò chuyện, buổi học và những năm tháng đáng nhớ.</p>
          <div className="footer-features"><span>Wifi miễn phí</span><span>Ổ cắm tại bàn</span><span>Không gian học nhóm</span></div>
        </section>

        <section>
          <h3>Liên hệ</h3>
          <ul className="footer-contact">
            <li>
              <MapPin size={16} />
              <a href={STORE_MAP_URL} target="_blank" rel="noreferrer" aria-label="Mở địa chỉ Năm Tháng Coffee trên Google Maps">
                {STORE_ADDRESS}
              </a>
            </li>
            <li><Phone size={16} /><a href="tel:0900000000">0900 000 000</a></li>
            <li><Mail size={16} /><a href="mailto:hello@namthang.coffee">hello@namthang.coffee</a></li>
          </ul>
        </section>

        <section>
          <h3>Giờ mở cửa</h3>
          <div className="footer-hours"><Clock3 size={17} /><div><b>Thứ hai – Chủ nhật</b><span>07:00 – 22:00 mỗi ngày</span></div></div>
          <p className="footer-note">Phục vụ tại quán và đặt trước trên website.</p>
        </section>
      </div>
      <section className="footer-location">
        <div className="footer-location-copy">
          <span>GHÉ NĂM THÁNG</span>
          <h3>Một góc quen cạnh HaUI</h3>
          <p><MapPin size={16} /><a href={STORE_MAP_URL} target="_blank" rel="noreferrer">{STORE_ADDRESS}</a></p>
          <a className="footer-directions" href={STORE_MAP_URL} target="_blank" rel="noreferrer">Mở chỉ đường trên Google Maps <ExternalLink size={14} /></a>
        </div>
        <a className="footer-map" href={STORE_MAP_URL} target="_blank" rel="noreferrer" aria-label="Mở chỉ đường đến Năm Tháng Coffee trên Google Maps">
          <iframe title="Bản đồ chỉ đường đến Năm Tháng Coffee" src={STORE_MAP_EMBED_URL} loading="lazy" referrerPolicy="no-referrer-when-downgrade" aria-hidden="true" />
          <div className="footer-map-label"><MapPin size={17} /><b>Năm Tháng Coffee</b><small>Nhấn để xem chỉ đường</small></div>
        </a>
      </section>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Năm Tháng Coffee. All rights reserved.</span><span><Link to="/chinh-sach-doi-tra">Chính sách đổi trả</Link> · <span>Điều khoản sử dụng</span></span></div>
    </footer>
  );
}
