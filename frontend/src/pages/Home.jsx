import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Coffee, Users, Wifi } from 'lucide-react';
import { api } from '../lib/api';
import { useRealtime } from '../lib/ws';
import { productImage } from '../lib/productImage';
import { productDescription } from '../lib/productCopy';
import { DEMO_PRODUCTS } from '../lib/demoCatalog';
import { newsItems } from '../lib/news';
import CommunityMemories from '../components/CommunityMemories';
import IntroBeans from '../components/IntroBeans';
import { useLanguage } from '../lib/useLanguage';
import './home-clean.css';

export default function Home() {
  const [popular, setPopular] = useState(null);
  const [stats, setStats] = useState([0, 0, 0, 0]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [newsIndex, setNewsIndex] = useState(0);
  const language = useLanguage();
  const navigate = useNavigate();
  // MỚI: Quản lý sửa món ở nơi khác thì mục "Món bán chạy/nổi bật" ở trang chủ tự cập nhật —
  // xem CatalogEventsProducer (catalog-service).
  const [catalogVersion, setCatalogVersion] = useState(0);
  useRealtime('/topic/catalog', () => setCatalogVersion((v) => v + 1));

  useEffect(() => {
    api
      .get('/products', { available: true })
      .then((list) => setPopular(list.slice(0, 4)))
      .catch(() => setPopular(DEMO_PRODUCTS.slice(0, 4)));
  }, [catalogVersion]);

  useEffect(() => {
    const startedAt = performance.now();
    const animate = (now) => {
      const progress = Math.min((now - startedAt) / 1300, 1);
      setStats([Math.round(1200 * progress), Math.round(15000 * progress), (4.9 * progress).toFixed(1), Math.round(3 * progress)]);
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    if (!popular || popular.length < 2) return undefined;
    const timer = window.setInterval(() => setFeaturedIndex((current) => (current + 1) % popular.length), 2000);
    return () => window.clearInterval(timer);
  }, [popular]);

  useEffect(() => {
    const timer = window.setInterval(() => setNewsIndex((current) => (current + 1) % newsItems.length), 4800);
    return () => window.clearInterval(timer);
  }, []);

  const featuredProducts = popular || [];
  const featured = featuredProducts.length > 1 ? [featuredProducts[featuredIndex % featuredProducts.length], featuredProducts[(featuredIndex + 1) % featuredProducts.length]] : featuredProducts;
  const moveFeatured = (direction) => setFeaturedIndex((current) => (current + direction + featuredProducts.length) % featuredProducts.length);
  const visibleNews = Array.from({ length: Math.min(3, newsItems.length) }, (_, offset) => newsItems[(newsIndex + offset) % newsItems.length]);
  const moveNews = (direction) => setNewsIndex((current) => (current + direction + newsItems.length) % newsItems.length);

  return (
    <div className="home-page">
      <IntroBeans />
      <div className="home-marquee" aria-label={language === 'en' ? 'A note from Năm Tháng' : 'Thông điệp từ Năm Tháng'}><span className="home-marquee-label">NĂM THÁNG</span><div>{(language === 'en' ? ['Coffee made with care', 'A little corner for unhurried meetings', 'Meet us at a table by the window', 'On busy days, stay a little longer'] : ['Cà phê được pha tử tế', 'Một góc nhỏ cho những cuộc gặp không vội', 'Hẹn bạn ở chiếc bàn gần cửa sổ', 'Những ngày vội, mời bạn ngồi lại']).concat(language === 'en' ? ['Coffee made with care', 'A little corner for unhurried meetings', 'Meet us at a table by the window', 'On busy days, stay a little longer'] : ['Cà phê được pha tử tế', 'Một góc nhỏ cho những cuộc gặp không vội', 'Hẹn bạn ở chiếc bàn gần cửa sổ', 'Những ngày vội, mời bạn ngồi lại']).map((item, index) => <span key={`${item}-${index}`}>{index > 0 && <b>•</b>}{item}</span>)}</div></div>
      <section className="hero">
        <img
          className="hero-photo"
          src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1800&q=90"
          alt="Không gian cà phê Năm Tháng"
        />
        <div className="hero-copy">
          <p className="eyebrow">
            NĂM THÁNG
          </p>
          <h1>
            <span className="hero-title-line">Nơi những <i>năm tháng</i></span><br />
            trở thành kỷ niệm.
          </h1>
          <p>
            Có những ngày chỉ cần một ly cà phê, vài người bạn và một chỗ ngồi để tuổi trẻ ở lại lâu hơn.
          </p>
          <div className="hero-tags">
            <span>HỌC TẬP</span>
            <span>LÀM VIỆC</span>
            <span>GẶP GỠ</span>
          </div>
          <Link to="/menu" className="hero-cta">
            Chọn món cho hôm nay →
          </Link>
        </div>
      </section>

      <section className="home-stats" aria-label={language === 'en' ? 'Năm Tháng Coffee in numbers' : 'Những con số của Năm Tháng Coffee'}>
        <div className="home-stats-heading"><span>NĂM THÁNG</span><h2>{language === 'en' ? 'One seat, countless memories.' : 'Một chỗ ngồi, thật nhiều kỷ niệm.'}</h2></div>
        <div className="home-stats-list">
          <div><b>{stats[0].toLocaleString()}+</b><small>{language === 'en' ? <>MEMBER<br />GUESTS</> : <>KHÁCH HÀNG<br />THÀNH VIÊN</>}</small></div>
          <div><b>{stats[1].toLocaleString()}+</b><small>{language === 'en' ? <>CUPS OF COFFEE<br />SERVED</> : <>LY CÀ PHÊ<br />ĐÃ PHỤC VỤ</>}</small></div>
          <div><b>{stats[2]}/5</b><small>{language === 'en' ? <>GUEST<br />RATING</> : <>ĐIỂM ĐÁNH GIÁ<br />TỪ KHÁCH HÀNG</>}</small></div>
          <div><b>{String(stats[3]).padStart(2, '0')}</b><small>{language === 'en' ? <>MEETING<br />SPACES</> : <>KHÔNG GIAN<br />GẶP GỠ</>}</small></div>
        </div>
      </section>

      {popular?.length > 0 && <section className="home-popular">
        <div className="featured-carousel"><div className="featured-banners">{featured.map((product, index) => <article className={`featured-banner featured-banner-${index + 1}`} key={product.id} role="button" tabIndex={0} onClick={() => navigate(`/menu/${product.id}`, { state: { product } })} onKeyDown={(event) => { if (event.key === 'Enter') navigate(`/menu/${product.id}`, { state: { product } }); }}><img src={productImage(product)} alt={product.name} /><div className="featured-banner-copy"><span>{language === 'en' ? (index === 0 ? 'TODAY’S PICK' : 'GENTLE FLAVOUR') : (index === 0 ? 'MÓN CHỌN HÔM NAY' : 'HƯƠNG VỊ DỊU DÀNG')}</span><h2>{product.name}</h2><p>{productDescription(product)}</p><div><b>{Number(product.basePrice).toLocaleString('vi-VN')}đ</b><em>{language === 'en' ? 'Discover this drink →' : 'Khám phá món →'}</em></div></div></article>)}</div>{featuredProducts.length > 2 && <><button className="featured-arrow featured-prev" aria-label={language === 'en' ? 'Previous drink' : 'Món trước'} onClick={() => moveFeatured(-1)}><ChevronLeft size={23} /></button><button className="featured-arrow featured-next" aria-label={language === 'en' ? 'Next drink' : 'Món tiếp theo'} onClick={() => moveFeatured(1)}><ChevronRight size={23} /></button><div className="featured-dots">{featuredProducts.map((product, index) => <button key={product.id} aria-label={`${language === 'en' ? 'View' : 'Xem'} ${product.name}`} className={index === featuredIndex ? 'active' : ''} onClick={() => setFeaturedIndex(index)} />)}</div></>}</div>
      </section>}

      <section className="home-about">
        <div className="about-intro"><img className="about-intro-photo" src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1000&q=85" alt="Góc ngồi ấm áp tại Năm Tháng" /><div className="about-intro-copy"><span>NĂM THÁNG COFFEE</span><h2>Một nơi để<br />chậm lại một chút.</h2><p>Từ buổi học vội, cuộc gặp gỡ ngẫu hứng đến những chiều chỉ muốn ngồi yên — Năm Tháng luôn chừa sẵn một góc nhỏ cho bạn.</p><div className="about-features"><span><Wifi size={14} /> Wifi tốc độ cao</span><span><Users size={14} /> Bàn học nhóm</span></div></div></div>
        <div className="about-values"><article><div className="about-icon"><Coffee size={20} /></div><div><b>Một góc nhỏ cho tuổi trẻ</b><p>Học bài, chạy deadline hay đơn giản là ngồi cùng những người bạn thân.</p></div></article><article><div className="about-icon"><Coffee size={20} /></div><div><b>Cà phê được pha tử tế</b><p>Từng món được chuẩn bị chỉn chu để cuộc trò chuyện của bạn không bị gián đoạn.</p></div></article><article><div className="about-icon"><Users size={20} /></div><div><b>Không gian dành cho kết nối</b><p>Bàn rộng, ổ cắm đầy đủ và những góc ngồi vừa riêng tư, vừa ấm áp.</p></div></article><article><div className="about-icon"><Wifi size={20} /></div><div><b>Ký ức ở lại lâu hơn</b><p>Trở lại bất cứ khi nào bạn cần một chỗ ngồi quen thuộc cho riêng mình.</p></div></article></div>
      </section>

      <section className="home-news">
        <div className="news-heading"><span>TIN TỨC &amp; CÂU CHUYỆN</span><h2>Những điều đang diễn ra ở Năm Tháng</h2><p>Những lát cắt nhỏ từ không gian, hương vị và những cuộc gặp gỡ mỗi ngày.</p></div>
        <div className="news-carousel"><div className="news-grid">{visibleNews.map((article) => <article key={article.slug}><img src={article.image} alt={article.title} /><span>{article.tag}</span><h3>{article.title}</h3><p>{article.summary}</p><Link to={`/tin-tuc/${article.slug}`}>Đọc câu chuyện →</Link></article>)}</div><button className="news-arrow news-prev" aria-label="Tin trước" onClick={() => moveNews(-1)}><ChevronLeft size={20} /></button><button className="news-arrow news-next" aria-label="Tin tiếp theo" onClick={() => moveNews(1)}><ChevronRight size={20} /></button><div className="news-dots">{newsItems.map((article, index) => <button key={article.slug} aria-label={`Xem ${article.title}`} className={index === newsIndex ? 'active' : ''} onClick={() => setNewsIndex(index)} />)}</div></div>
      </section>
      <CommunityMemories />
    </div>
  );
}
