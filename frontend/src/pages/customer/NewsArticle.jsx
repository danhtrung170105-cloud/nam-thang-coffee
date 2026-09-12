import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getNews } from '../../lib/news';
import './news-article.css';

export default function NewsArticle() {
  const article = getNews(useParams().slug);
  if (!article) return <div className="news-not-found"><h2>Không tìm thấy câu chuyện này</h2><Link to="/">Trở về trang chủ</Link></div>;
  return <article className="news-article-page">
    <Link className="news-back" to="/"><ArrowLeft size={17} /> Trở về trang chủ</Link>
    <header className="news-article-hero"><img src={article.image} alt={article.title} /><div><span>{article.tag}</span><h1>{article.title}</h1><p>{article.summary}</p></div></header>
    <div className="news-article-body"><p className="news-article-lead">Có những câu chuyện không cần bắt đầu bằng điều gì lớn lao. Chỉ cần một chiếc bàn trống, một mùi hương quen và một khoảng thời gian đủ chậm để lòng mình kịp lắng nghe.</p>{article.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}<blockquote>“Có những năm tháng, ta nhớ không phải vì đã đi xa đến đâu, mà vì đã từng có một nơi để trở về.”</blockquote><p>Và nếu một ngày nào đó bạn cần một điểm hẹn để bắt đầu một câu chuyện mới, Năm Tháng vẫn chừa sẵn cho bạn một chiếc bàn nhỏ, một ly nước vừa đủ thơm và một khoảng bình yên để ở lại lâu hơn.</p></div>
  </article>;
}
