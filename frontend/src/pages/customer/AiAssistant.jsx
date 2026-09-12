import { ArrowUpRight, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api';
import './ai-assistant.css';

const SUGGESTIONS = [
  'Mình muốn đồ ít ngọt, không cà phê, khoảng 40.000đ',
  'Gợi ý một món giúp mình tỉnh táo để làm bài',
  'Món nào đang được khách gọi nhiều?',
  'Mình muốn tìm một món matcha dễ uống',
];

export default function AiAssistant() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const send = async (text) => {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    setMessages((current) => [...current, { role: 'user', text: message }]);
    setInput(''); setLoading(true);
    try { const response = await api.post('/ai/chat', { message }); setMessages((current) => [...current, { role: 'ai', text: response.reply }]); }
    catch { setMessages((current) => [...current, { role: 'ai', text: 'Mình chưa thể trả lời ngay lúc này. Bạn thử hỏi lại giúp mình nhé.' }]); }
    finally { setLoading(false); }
  };
  return <section className="ai-assistant-page"><div className="ai-shell">
    <div className="ai-shell-top"><span><Sparkles size={13} /> Năm Tháng AI</span><small><i /> Trợ lý chọn món</small></div>
    <div className={`ai-dialogue${messages.length ? ' has-conversation' : ''}`} aria-live="polite">
      {!messages.length && <div className="ai-empty-state"><span className="ai-empty-icon"><Sparkles size={25} /></span><h1>Hỏi trợ lý AI bất cứ điều gì</h1><p>Nói về khẩu vị, tâm trạng hoặc khoảng giá — mình sẽ tìm món phù hợp từ thực đơn Năm Tháng.</p></div>}
      {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`ai-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}><span>{message.role === 'ai' && <Sparkles size={13} />}</span><p>{message.text}</p></div>)}
      {loading && <div className="ai-typing"><i /><i /><i /><span>Đang tìm món phù hợp</span></div>}
    </div>
    <div className="ai-bottom-area"><p className="ai-suggestion-caption">Gợi ý câu hỏi cho trợ lý</p><div className="ai-suggestion-grid">{SUGGESTIONS.map((suggestion) => <button type="button" key={suggestion} onClick={() => send(suggestion)} disabled={loading}><span>{suggestion}</span><ArrowUpRight size={15} /></button>)}</div><form className="ai-composer" onSubmit={(event) => { event.preventDefault(); send(); }}><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Nhắn điều bạn muốn hỏi về Năm Tháng..." aria-label="Nhắn cho trợ lý AI" /><button type="submit" disabled={loading || !input.trim()} aria-label="Gửi câu hỏi"><Send size={18} /></button></form><p className="ai-privacy-note">Dùng dữ liệu thực đơn của quán · Nhấn Enter để gửi</p></div>
  </div></section>;
}
