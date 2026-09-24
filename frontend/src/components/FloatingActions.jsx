import { ArrowUp, ArrowUpRight, Bot, Mail, MessageCircle, Music, Phone, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { ambientTrackCredit, isAmbientPlaying, toggleAmbientSound } from '../lib/ambientSound';
import { productImage } from '../lib/productImage';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProductModal from './ProductModal';
import AuthRequiredModal from './AuthRequiredModal';
import './floating-actions.css';

export default function FloatingActions() {
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { user } = useAuth();
  const { push } = useToast();
  // Trợ lý AI tự thêm món khi khách vãng lai gõ "đặt giúp mình món..." — phải chặn đúng lúc
  // này và mời đăng ký, thay vì âm thầm thêm vào giỏ của một khách chưa có tài khoản.
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [open, setOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [openAiProduct, setOpenAiProduct] = useState(null);
  const [aiToppings, setAiToppings] = useState(null);
  const [aiQuantity, setAiQuantity] = useState(1);
  const [musicOn, setMusicOn] = useState(false);
  const [showHint, setShowHint] = useState(false);
  // MỚI: khung chat mini không tự cuộn xuống tin nhắn mới nhất — khách phải tự kéo xuống
  // mỗi lần AI trả lời, dễ tưởng nhầm là trợ lý không phản hồi. Cuộn xuống đáy mỗi khi có
  // tin nhắn mới hoặc lúc đang hiện hiệu ứng "đang gõ".
  const aiDialogueRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 420);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMusicOn(isAmbientPlaying());
  }, []);

  useEffect(() => {
    const el = aiDialogueRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [aiMessages, aiLoading]);

  const handleToggleMusic = async () => {
    const nowPlaying = await toggleAmbientSound();
    setMusicOn(nowPlaying);
    setShowHint(false);
  };

  const askAssistant = async (event) => {
    event.preventDefault();
    const message = aiInput.trim();
    if (!message || aiLoading) return;
    setAiMessages((current) => [...current, { role: 'user', text: message }]);
    setAiInput('');
    setAiLoading(true);
    try {
      const response = await api.post('/ai/chat', { message });
      setAiMessages((current) => [...current, {
        role: 'ai', text: response.reply, suggestions: response.suggestions || [],
      }]);
      // ai-service chỉ trả về ý định ADD_TO_CART; việc thêm vào giỏ thật phải diễn ra
      // trên trình duyệt của đúng khách đang dùng web, không thể làm ở server AI.
      if (response.actions?.length) {
        await Promise.all(response.actions.map((action) => applyAiAction(action)));
      }
    } catch {
      setAiMessages((current) => [...current, { role: 'ai', text: 'Trợ lý đang bận một chút. Bạn thử lại sau nhé.' }]);
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiAction = async (action) => {
    if (action?.type !== 'ADD_TO_CART' || !action.productId) return;
    if (!user) {
      setAiMessages((current) => [...current, { role: 'ai', text: 'Bạn cần đăng ký tài khoản Năm Tháng để mình thêm món vào giỏ giúp bạn nhé.' }]);
      setShowAuthPrompt(true);
      return;
    }
    try {
      const product = await api.get(`/products/${action.productId}`);
      const quantity = Math.max(1, Number(action.quantity) || 1);
      const isDrink = !/bánh|ăn nhẹ/i.test(product.category?.name || '');
      if (product.sizes?.length > 0 || isDrink) {
        const toppings = aiToppings || await api.get('/toppings');
        if (!aiToppings) setAiToppings(toppings);
        setAiQuantity(quantity);
        setOpenAiProduct(product);
        push(`Hãy chọn size${isDrink ? ', mức đường và đá' : ''} cho ${product.name} nhé.`, 'info');
        return;
      }
      addItem(product, { size: null, toppings: [], quantity, unitPrice: Number(product.basePrice) });
      push(`Đã thêm ${quantity} ${product.name} vào giỏ hàng`, 'success');
    } catch {
      push(`Chưa thể thêm ${action.productName || 'món này'} vào giỏ hàng. Bạn thử lại nhé.`, 'error');
    }
  };

  return <div className="floating-actions">
    {aiOpen && <section className="ai-popover" aria-label="Trợ lý chọn món">
      <button className="contact-close" onClick={() => setAiOpen(false)} aria-label="Đóng"><X size={17} /></button>
      <div className="ai-popover-head"><span><Bot size={19} /></span><div><b>Năm Tháng AI</b><small><i /> Trợ lý chọn món đang sẵn sàng</small></div></div>
      <div className={`ai-mini-dialogue${aiMessages.length ? ' has-messages' : ''}`} ref={aiDialogueRef}>
        {!aiMessages.length && <div className="ai-mini-empty"><span><Sparkles size={20} /></span><b>Hôm nay bạn muốn uống gì?</b><p>Nói về khẩu vị, tâm trạng hoặc khoảng giá — mình sẽ gợi ý món phù hợp.</p></div>}
        {aiMessages.map((item, index) => <div className={`ai-mini-message ${item.role}`} key={`${item.role}-${index}`}>
          {item.role === 'ai' && <span className="ai-mini-avatar" aria-hidden="true"><Bot size={14} /></span>}
          <div>
            <p>{item.text}</p>
            {item.suggestions?.length > 0 && <div className="ai-mini-products">
              {item.suggestions.map((product) => <button type="button" key={product.id} onClick={() => navigate(`/menu/${product.id}`)}>
                <img src={productImage(product)} alt="" />
                <span><b>{product.name}</b><small>{Number(product.basePrice || 0).toLocaleString('vi-VN')}đ</small></span>
              </button>)}
            </div>}
          </div>
        </div>)}
        {aiLoading && <div className="ai-mini-typing"><i /><i /><i /></div>}
      </div>
      {!aiMessages.length && <div className="ai-mini-suggestions"><button onClick={() => { setAiInput('Mình muốn đồ ít ngọt, khoảng 40.000đ'); }}>Đồ ít ngọt, khoảng 40.000đ</button><button onClick={() => { setAiInput('Gợi ý một món giúp mình tỉnh táo'); }}>Gợi ý món tỉnh táo</button></div>}
      <form className="ai-popover-form" onSubmit={askAssistant}><input value={aiInput} onChange={(event) => setAiInput(event.target.value)} placeholder="Ví dụ: đồ ít ngọt, 40.000đ" autoFocus />{aiInput && (
  <button type="button" className="input-clear-btn" onClick={() => setAiInput('')} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}<button type="submit" disabled={aiLoading || !aiInput.trim()} aria-label="Gửi câu hỏi">{aiLoading ? <i /> : <Send size={17} />}</button></form>
    </section>}
    {open && <section className="contact-popover" aria-label="Kênh liên hệ Năm Tháng"><button className="contact-close" onClick={() => setOpen(false)} aria-label="Đóng"><X size={17} /></button><div className="contact-popover-head"><div className="contact-popover-icon"><MessageCircle size={19} /></div><div><b>Liên hệ Năm Tháng</b><span><i /> Đang sẵn sàng hỗ trợ</span></div></div><p>Chọn kênh thuận tiện nhất, chúng mình sẽ phản hồi trong giờ mở cửa.</p><div className="contact-channels"><a className="contact-channel phone" href="tel:0900000000"><span><Phone size={17} /></span><div><small>GỌI ĐIỆN</small><b>0900 000 000</b></div><ArrowUpRight size={15} /></a><a className="contact-channel zalo" href="https://zalo.me/0900000000" target="_blank" rel="noreferrer"><span className="zalo-mark">Z</span><div><small>NHẮN QUA ZALO</small><b>Năm Tháng Coffee</b></div><ArrowUpRight size={15} /></a><a className="contact-channel email" href="mailto:hello@namthang.coffee"><span><Mail size={17} /></span><div><small>EMAIL</small><b>hello@namthang.coffee</b></div><ArrowUpRight size={15} /></a></div><footer>07:00 – 22:00 · Phản hồi mỗi ngày</footer></section>}
    <button className={`ai-fab${aiOpen ? ' active' : ''}`} onClick={() => { setAiOpen((current) => !current); setOpen(false); }} aria-label="Trợ lý chọn món" aria-expanded={aiOpen}><Bot size={21} /><span>Trợ lý chọn món</span></button>
    <button className="contact-fab" onClick={() => { setOpen((current) => !current); setAiOpen(false); }} aria-label="Liên hệ"><MessageCircle size={20} /></button>
    <div style={{ position: 'relative' }}>
      {showHint && <span className="music-hint"><b>{musicOn ? 'Đang phát nhạc nền' : 'Bật nhạc nền quán'}</b><small>{ambientTrackCredit}</small></span>}
      <button
        className={`music-fab${musicOn ? ' playing' : ''}`}
        onClick={handleToggleMusic}
        onMouseEnter={() => setShowHint(true)}
        onMouseLeave={() => setShowHint(false)}
        aria-label={musicOn ? 'Tắt giai điệu Năm Tháng' : 'Bật giai điệu Năm Tháng'}
        aria-pressed={musicOn}
      >
        {musicOn ? <span className="music-bars"><span /><span /><span /><span /></span> : <Music size={18} />}
      </button>
    </div>
    {showTop && <button className="top-fab" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Về đầu trang"><ArrowUp size={20} /></button>}
    {openAiProduct && <ProductModal product={openAiProduct} toppings={aiToppings || []} initialQuantity={aiQuantity} onClose={() => setOpenAiProduct(null)} />}
    {showAuthPrompt && <AuthRequiredModal onClose={() => setShowAuthPrompt(false)} />}
  </div>;
}
