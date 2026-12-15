import { ArrowUp, ArrowUpRight, Bot, Mail, MessageCircle, MoreHorizontal, Music, Phone, Send, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { getAmbientStatus, subscribeAmbientSound, stopAmbientSound, toggleAmbientSound } from '../lib/ambientSound';
import { productImage } from '../lib/productImage';
import { localizeProductName } from '../lib/productCopy';
import { useLanguage } from '../lib/useLanguage';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProductModal from './ProductModal';
import AuthRequiredModal from './AuthRequiredModal';
import './floating-actions.css';

export default function FloatingActions() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { addItem } = useCart();
  const { user } = useAuth();
  const { push } = useToast();
  const language = useLanguage();
  const english = language === 'en';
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
  const [musicStatus, setMusicStatus] = useState(getAmbientStatus);
  const musicOn = musicStatus === 'playing' || musicStatus === 'loading';
  const [supportOpen, setSupportOpen] = useState(false);
  const supportTriggerRef = useRef(null);
  const panelRef = useRef(null);
  const expanded = supportOpen || aiOpen || open;
  const closePanels = useCallback(() => {
    setSupportOpen(false);
    setAiOpen(false);
    setOpen(false);
    supportTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    setSupportOpen(false);
    setAiOpen(false);
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!expanded) return;
    const panel = panelRef.current;
    const focusable = () => [...(panel?.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled)') || [])];
    (panel?.querySelector('input') || focusable()[0])?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closePanels(); }
      if (event.key === 'Tab') {
        const elements = focusable();
        if (!elements.length) return;
        const first = elements[0], last = elements[elements.length - 1];
        if (!panel.contains(document.activeElement)) {
          event.preventDefault(); (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded, supportOpen, aiOpen, open, closePanels]);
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
    const unsubscribe = subscribeAmbientSound(setMusicStatus);
    setMusicStatus(getAmbientStatus());
    return () => { unsubscribe(); void stopAmbientSound(); };
  }, []);

  useEffect(() => {
    const el = aiDialogueRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [aiMessages, aiLoading]);

  const handleToggleMusic = () => { void toggleAmbientSound(); };

  const askAssistant = async (event) => {
    event.preventDefault();
    const message = aiInput.trim();
    if (!message || aiLoading) return;
    setAiMessages((current) => [...current, { role: 'user', text: message }]);
    setAiInput('');
    setAiLoading(true);
    try {
      // Gửi vài lượt gần nhất để các câu như "70 cốc này" hiểu đúng món vừa được nhắc.
      // Backend chỉ dùng lịch sử này làm ngữ cảnh hội thoại, không lưu nó thành dữ liệu đơn hàng.
      const history = aiMessages.slice(-6).map(({ role, text }) => ({ role, text }));
      const response = await api.post('/ai/chat', { message, history, locale: language });
      setAiMessages((current) => [...current, {
        role: 'ai', text: response.reply, suggestions: response.suggestions || [],
      }]);
      // ai-service chỉ trả về ý định ADD_TO_CART; việc thêm vào giỏ thật phải diễn ra
      // trên trình duyệt của đúng khách đang dùng web, không thể làm ở server AI.
      if (response.actions?.length) {
        await Promise.all(response.actions.map((action) => applyAiAction(action)));
      }
    } catch {
      setAiMessages((current) => [...current, { role: 'ai', text: english ? 'I am a little busy right now. Please try again in a moment.' : 'Trợ lý đang bận một chút. Bạn thử lại sau nhé.' }]);
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiAction = async (action) => {
    if (action?.type !== 'ADD_TO_CART' || !action.productId) return;
    if (!user) {
      setAiMessages((current) => [...current, { role: 'ai', text: 'Bạn cần đăng ký tài khoản Năm Tháng để mình thêm món vào giỏ giúp bạn nhé.' }]);
      closePanels();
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
        closePanels();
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
    {expanded && <button type="button" tabIndex={-1} className="support-backdrop" aria-label={english ? 'Close support' : 'Đóng hỗ trợ'} onClick={closePanels} />}
    {supportOpen && <section id="support-panel" ref={panelRef} className="support-panel" role="dialog" aria-modal="true" aria-labelledby="support-title">
      <div className="support-heading"><h2 id="support-title">{english ? 'How can we help?' : 'Bạn cần hỗ trợ gì?'}</h2><button type="button" className="contact-close" aria-label={english ? 'Close' : 'Đóng'} onClick={closePanels}><X size={17} /></button></div>
      <button type="button" className="support-option" onClick={() => { setSupportOpen(false); setAiOpen(true); }}><Bot size={21} /><span><b>{english ? 'AI assistant' : 'Trợ lý AI'}</b><small>{english ? 'Find a drink to suit your taste' : 'Gợi ý món theo khẩu vị của bạn'}</small></span><ArrowUpRight size={16} /></button>
      <button type="button" className="support-option" onClick={() => { setSupportOpen(false); setOpen(true); }}><MessageCircle size={21} /><span><b>{english ? 'Contact the café' : 'Liên hệ quán'}</b><small>{english ? 'Phone, Zalo and email' : 'Điện thoại, Zalo và email'}</small></span><ArrowUpRight size={16} /></button>
      <button type="button" className="support-option" aria-pressed={musicOn} aria-busy={musicStatus === 'loading'} onClick={handleToggleMusic}><Music size={21} /><span><b>{english ? 'Background music' : 'Nhạc nền'}</b><small>{musicStatus === 'loading' ? (english ? 'Loading · tap to cancel' : 'Đang tải · nhấn để hủy') : musicStatus === 'error' ? (english ? 'Unavailable · tap to retry' : 'Không tải được · nhấn thử lại') : musicOn ? (english ? 'Playing · tap to pause' : 'Đang bật · nhấn để tắt') : (english ? 'Off · tap to play' : 'Đang tắt · nhấn để bật')}</small></span><span className="support-music-state">{musicOn ? (english ? 'On' : 'Bật') : (english ? 'Off' : 'Tắt')}</span></button>
    </section>}
    {aiOpen && <section id="support-panel" ref={panelRef} role="dialog" aria-modal="true" className="ai-popover" aria-label={english ? 'Menu assistant' : 'Trợ lý chọn món'}>
      <button className="contact-close" onClick={closePanels} aria-label={english ? 'Close' : 'Đóng'}><X size={17} /></button>
      <div className="ai-popover-head"><span><Bot size={19} /></span><div><b>Năm Tháng AI</b><small><i /> {english ? 'Your menu assistant is ready' : 'Trợ lý chọn món đang sẵn sàng'}</small></div></div>
      <div className={`ai-mini-dialogue${aiMessages.length ? ' has-messages' : ''}`} ref={aiDialogueRef}>
        {!aiMessages.length && <div className="ai-mini-empty"><span><Sparkles size={20} /></span><b>{english ? 'What would you like today?' : 'Hôm nay bạn muốn uống gì?'}</b><p>{english ? 'Tell me your taste, mood or budget and I will suggest a suitable drink.' : 'Nói về khẩu vị, tâm trạng hoặc khoảng giá — mình sẽ gợi ý món phù hợp.'}</p></div>}
        {aiMessages.map((item, index) => <div className={`ai-mini-message ${item.role}`} key={`${item.role}-${index}`}>
          {item.role === 'ai' && <span className="ai-mini-avatar" aria-hidden="true"><Bot size={14} /></span>}
          <div>
            <p>{item.text}</p>
            {item.suggestions?.length > 0 && <div className="ai-mini-products">
              {item.suggestions.map((product) => <button type="button" key={product.id} onClick={() => navigate(`/menu/${product.id}`)}>
                <img src={productImage(product)} alt="" />
                <span><b>{localizeProductName(product, language)}</b><small>{Number(product.basePrice || 0).toLocaleString('vi-VN')}đ</small></span>
              </button>)}
            </div>}
          </div>
        </div>)}
        {aiLoading && <div className="ai-mini-typing"><i /><i /><i /></div>}
      </div>
      {!aiMessages.length && <div className="ai-mini-suggestions"><button onClick={() => { setAiInput(english ? 'I would like a less sweet drink, around 40,000đ' : 'Mình muốn đồ ít ngọt, khoảng 40.000đ'); }}>{english ? 'Less sweet, around 40,000đ' : 'Đồ ít ngọt, khoảng 40.000đ'}</button><button onClick={() => { setAiInput(english ? 'Suggest a drink to help me stay awake' : 'Gợi ý một món giúp mình tỉnh táo'); }}>{english ? 'A drink to stay awake' : 'Gợi ý món tỉnh táo'}</button></div>}
      <form className="ai-popover-form" onSubmit={askAssistant}><input value={aiInput} onChange={(event) => setAiInput(event.target.value)} placeholder={english ? 'e.g. less sweet, 40,000đ' : 'Ví dụ: đồ ít ngọt, 40.000đ'} autoFocus />{aiInput && (
  <button type="button" className="input-clear-btn" onClick={() => setAiInput('')} aria-label={english ? 'Clear' : 'Xóa'} tabIndex={-1}>
    <X size={13} />
  </button>
)}<button type="submit" disabled={aiLoading || !aiInput.trim()} aria-label={english ? 'Send question' : 'Gửi câu hỏi'}>{aiLoading ? <i /> : <Send size={17} />}</button></form>
    </section>}
    {open && <section id="support-panel" ref={panelRef} role="dialog" aria-modal="true" className="contact-popover" aria-label="Kênh liên hệ Năm Tháng"><button className="contact-close" onClick={closePanels} aria-label="Đóng"><X size={17} /></button><div className="contact-popover-head"><div className="contact-popover-icon"><MessageCircle size={19} /></div><div><b>Liên hệ Năm Tháng</b><span><i /> Đang sẵn sàng hỗ trợ</span></div></div><p>Chọn kênh thuận tiện nhất, chúng mình sẽ phản hồi trong giờ mở cửa.</p><div className="contact-channels"><a className="contact-channel phone" href="tel:0900000000"><span><Phone size={17} /></span><div><small>GỌI ĐIỆN</small><b>0900 000 000</b></div><ArrowUpRight size={15} /></a><a className="contact-channel zalo" href="https://zalo.me/0900000000" target="_blank" rel="noreferrer"><span className="zalo-mark">Z</span><div><small>NHẮN QUA ZALO</small><b>Năm Tháng Coffee</b></div><ArrowUpRight size={15} /></a><a className="contact-channel email" href="mailto:hello@namthang.coffee"><span><Mail size={17} /></span><div><small>EMAIL</small><b>hello@namthang.coffee</b></div><ArrowUpRight size={15} /></a></div><footer>07:00 – 22:00 · Phản hồi mỗi ngày</footer></section>}
    <button type="button" ref={supportTriggerRef} className="support-fab" onClick={() => expanded ? closePanels() : setSupportOpen(true)} aria-label={english ? 'Utilities' : 'Tiện ích'} aria-expanded={expanded} aria-controls={expanded ? 'support-panel' : undefined}><MoreHorizontal size={23} /><span className="support-trigger-label">{english ? 'Utilities' : 'Tiện ích'}</span></button>
    {showTop && !expanded && <button className="top-fab" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Về đầu trang"><ArrowUp size={20} /></button>}
    {openAiProduct && <ProductModal product={openAiProduct} toppings={aiToppings || []} initialQuantity={aiQuantity} onClose={() => setOpenAiProduct(null)} />}
    {showAuthPrompt && <AuthRequiredModal onClose={() => setShowAuthPrompt(false)} />}
  </div>;
}
