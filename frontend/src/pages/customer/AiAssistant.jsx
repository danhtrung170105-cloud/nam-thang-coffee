import { ArrowUpRight, Send, Sparkles, X} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import ProductCard from '../../components/ProductCard';
import ProductModal from '../../components/ProductModal';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import AuthRequiredModal from '../../components/AuthRequiredModal';
import './ai-assistant.css';

const SUGGESTIONS = [
  'Mình muốn đồ ít ngọt, không cà phê, khoảng 40.000đ',
  'Gợi ý một món giúp mình tỉnh táo để làm bài',
  'Món nào đang được khách gọi nhiều?',
  'Mình muốn tìm một món matcha dễ uống',
];

export default function AiAssistant() {
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { user } = useAuth();
  const { push } = useToast();
  // Khách vãng lai chỉ được xem gợi ý — thêm vào giỏ (tự động qua chat hoặc bấm thẻ gợi ý)
  // đều phải mời đăng ký trước, giống mọi lối thêm giỏ khác trên thực đơn.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  // Thêm thẳng từ khung chat: cần tải đủ dữ liệu món (size, topping) trước khi mở modal —
  // gợi ý AI trả về chỉ chứa thông tin rút gọn để hiện thẻ, không đủ cho bước chọn size/topping.
  const [openProduct, setOpenProduct] = useState(null);
  const [toppings, setToppings] = useState(null);
  const [aiQuantity, setAiQuantity] = useState(1);

  const send = async (text) => {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    setMessages((current) => [...current, { role: 'user', text: message }]);
    setInput(''); setLoading(true);
    try {
      const response = await api.post('/ai/chat', { message });
      setMessages((current) => [...current, { role: 'ai', text: response.reply, suggestions: response.suggestions || [] }]);
      // Hành động THẬT trợ lý đã thực hiện thay khách trong lúc trò chuyện (vd tự thêm giỏ
      // hàng) — ai-service không có giỏ hàng riêng nên chỉ trả về "ý định", còn việc thêm thật
      // vào CartContext (giỏ hàng thật của khách trên trình duyệt) là do frontend thực thi ở đây.
      if (response.actions?.length) {
        response.actions.forEach((action) => applyAction(action));
      }
    }
    catch { setMessages((current) => [...current, { role: 'ai', text: 'Mình chưa thể trả lời ngay lúc này. Bạn thử hỏi lại giúp mình nhé.', suggestions: [] }]); }
    finally { setLoading(false); }
  };

  const applyAction = async (action) => {
    if (action?.type !== 'ADD_TO_CART' || !action.productId) return;
    if (!user) {
      setMessages((current) => [...current, { role: 'ai', text: 'Bạn cần đăng ký tài khoản Năm Tháng để mình thêm món vào giỏ giúp bạn nhé.', suggestions: [] }]);
      setShowAuthPrompt(true);
      return;
    }
    try {
      const product = await api.get(`/products/${action.productId}`);
      const quantity = Math.max(1, Number(action.quantity) || 1);
      const isDrink = !/bánh|ăn nhẹ/i.test(product.category?.name || '');
      if (product.sizes?.length > 0 || isDrink) {
        const allToppings = toppings || await api.get('/toppings');
        if (!toppings) setToppings(allToppings);
        setAiQuantity(quantity);
        setOpenProduct(product);
        push(`Hãy chọn size${isDrink ? ', mức đường và đá' : ''} cho ${product.name} nhé.`, 'info');
        return;
      }
      addItem(product, { size: null, toppings: [], quantity, unitPrice: Number(product.basePrice) });
      push(`Đã thêm ${quantity} ${product.name} vào giỏ hàng`, 'success');
    } catch {
      push(`Mình không tự thêm được ${action.productName || 'món này'} vào giỏ hàng, bạn thêm giúp mình nhé.`, 'error');
    }
  };

  const viewProduct = (product) => navigate(`/menu/${product.id}`);

  const addProduct = async (product) => {
    if (!user) { setShowAuthPrompt(true); return; }
    try {
      const [full, allToppings] = await Promise.all([
        api.get(`/products/${product.id}`),
        toppings || api.get('/toppings'),
      ]);
      if (!toppings) setToppings(allToppings);
      setOpenProduct(full);
    } catch {
      navigate(`/menu/${product.id}`);
    }
  };

  return <section className="ai-assistant-page"><div className="ai-shell">
    <div className="ai-shell-top"><span><Sparkles size={13} /> Năm Tháng AI</span><small><i /> Trợ lý chọn món</small></div>
    <div className={`ai-dialogue${messages.length ? ' has-conversation' : ''}`} aria-live="polite">
      {!messages.length && <div className="ai-empty-state"><span className="ai-empty-icon"><Sparkles size={25} /></span><h1>Hỏi trợ lý AI bất cứ điều gì</h1><p>Nói về khẩu vị, tâm trạng hoặc khoảng giá — mình sẽ tìm món phù hợp từ thực đơn Năm Tháng.</p></div>}
      {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`ai-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
        <span>{message.role === 'ai' && <Sparkles size={13} />}</span>
        <div>
          <p>{message.text}</p>
          {message.suggestions?.length > 0 && (
            <div className="ai-product-suggestions">
              {message.suggestions.map((product) => (
                <ProductCard key={product.id} product={product} onView={viewProduct} onAdd={() => addProduct(product)} />
              ))}
            </div>
          )}
        </div>
      </div>)}
      {loading && <div className="ai-typing"><i /><i /><i /><span>Đang tìm món phù hợp</span></div>}
    </div>
    <div className="ai-bottom-area"><p className="ai-suggestion-caption">Gợi ý câu hỏi cho trợ lý</p><div className="ai-suggestion-grid">{SUGGESTIONS.map((suggestion) => <button type="button" key={suggestion} onClick={() => send(suggestion)} disabled={loading}><span>{suggestion}</span><ArrowUpRight size={15} /></button>)}</div><form className="ai-composer" onSubmit={(event) => { event.preventDefault(); send(); }}><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Nhắn điều bạn muốn hỏi về Năm Tháng..." aria-label="Nhắn cho trợ lý AI" />{input && (
  <button type="button" className="input-clear-btn" onClick={() => setInput('')} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}<button type="submit" disabled={loading || !input.trim()} aria-label="Gửi câu hỏi"><Send size={18} /></button></form><p className="ai-privacy-note">Dùng dữ liệu thực đơn của quán · Nhấn Enter để gửi</p></div>
  </div>
  {openProduct && <ProductModal product={openProduct} toppings={toppings || []} initialQuantity={aiQuantity} onClose={() => setOpenProduct(null)} />}
  {showAuthPrompt && <AuthRequiredModal returnTo="/ai" onClose={() => setShowAuthPrompt(false)} />}
  </section>;
}
