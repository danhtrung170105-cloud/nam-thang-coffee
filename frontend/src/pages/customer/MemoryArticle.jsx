import { ArrowLeft, Heart, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { memoryDate, memoryFallback } from '../../components/CommunityMemories';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import './memory-article.css';

export default function MemoryArticle() {
  const { id } = useParams(); const location = useLocation(); const { user } = useAuth(); const { push } = useToast();
  const [memory, setMemory] = useState(location.state?.memory || memoryFallback.find((item) => String(item.id) === id));
  useEffect(() => { if (String(id).startsWith('sample')) return; api.get(`/customer-memories/${id}`).then(setMemory).catch(() => {}); }, [id]);
  if (!memory) return <div className="memory-article-empty"><Link to="/">← Trở về trang chủ</Link><p>Không tìm thấy câu chuyện này.</p></div>;
  const like = async () => { if (user?.role !== 'CUSTOMER') { push('Hãy đăng nhập để gửi yêu thích', 'error'); return; } if (String(memory.id).startsWith('sample')) { setMemory((current) => ({ ...current, likes: (current.likes || 0) + 1 })); return; } try { setMemory(await api.post(`/customer-memories/${memory.id}/like`)); } catch (error) { push(error.message || 'Không thể gửi yêu thích', 'error'); } };
  const share = async () => { const shareData = { title: memory.title, text: `Một kỷ niệm tại Năm Tháng: ${memory.title}`, url: window.location.href }; try { if (navigator.share) await navigator.share(shareData); else { await navigator.clipboard.writeText(window.location.href); push('Đã sao chép liên kết để chia sẻ', 'success'); } } catch { /* Người dùng đóng hộp chia sẻ */ } };
  return <article className="memory-article"><Link className="memory-back" to="/"><ArrowLeft size={17} /> Trở về những kỷ niệm</Link><header>{memory.imageUrl && <img src={memory.imageUrl} alt="" />}<span>KỶ NIỆM ĐƯỢC LƯU GIỮ</span><h1>{memory.title}</h1><p>Được kể bởi <b>{memory.authorName}</b> · {memoryDate(memory.createdAt)}</p></header><div className="memory-article-body"><div className="memory-article-actions"><button onClick={like}><Heart size={18} /> {memory.likes || 0} yêu thích</button><button onClick={share}><Share2 size={18} /> Chia sẻ câu chuyện</button></div><div className="memory-article-copy">{memory.content.split('\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div><div className="memory-article-closing">Có những cuộc gặp rồi sẽ qua, nhưng điều mình từng cảm thấy ở đó vẫn có thể ở lại rất lâu.</div></div></article>;
}
