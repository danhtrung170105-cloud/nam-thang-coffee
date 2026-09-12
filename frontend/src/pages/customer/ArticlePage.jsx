import { Link, useParams } from 'react-router-dom';
import { newsItems } from '../../lib/news';

export default function ArticlePage({ memory = false }) {
  const params = useParams();
  const article = newsItems.find((item) => item.slug === params.slug) || newsItems[0];
  const title = memory ? 'Kỷ niệm ở Năm Tháng' : article.title;
  return <article className="panel" style={{ maxWidth: 760, margin: '36px auto' }}><span className="eyebrow">{memory ? 'KỶ NIỆM' : article.tag}</span><h1>{title}</h1><img src={article.image} alt="" style={{ width: '100%', borderRadius: 12 }} /><p style={{ marginTop: 18 }}>{memory ? 'Mỗi lần ghé qua là một kỷ niệm mới được lưu lại.' : article.summary}</p><Link className="btn" to="/">Về trang chủ</Link></article>;
}
