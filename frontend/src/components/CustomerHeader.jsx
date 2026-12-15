import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Gift, LayoutDashboard, LogOut, Menu, Search, Settings, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../lib/api';
import BrandLogo from './BrandLogo';
import './customer-header-clean.css';

const searchKey = (value = '') => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const STAFF_HOME = {
  BARISTA: '/pha-che',
  CASHIER: '/thu-ngan',
  MANAGER: '/quan-ly',
  OWNER: '/quan-ly',
};

export default function CustomerHeader() {
  const { user, logout } = useAuth();
  const accountName = user?.fullName?.trim() || user?.username?.trim() || user?.email?.split('@')[0] || '';
  const accountInitial = accountName.normalize('NFC').split(/\s+/).pop()?.charAt(0).toLocaleUpperCase('vi') || '?';
  const { count } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const searchInputRef = useRef(null);
  const searchFormRef = useRef(null);
  const [placeholder, setPlaceholder] = useState('');
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [products, setProducts] = useState([]);
  const [language, setLanguage] = useState(() => localStorage.getItem('nam-thang-language') || 'vi');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loyaltyPoints, setLoyaltyPoints] = useState(null);
  const closeSearch = () => {
    setSearchOpen(false);
    setSuggestions([]);
    // Bỏ con trỏ nhập liệu ngay cả khi lớp nền tối đã bắt sự kiện click.
    window.requestAnimationFrame(() => {
      searchInputRef.current?.blur();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
  };
  useEffect(() => {
    // Luôn lấy số dư mới nhất. Số điểm có thể thay đổi ngay khi đổi ưu đãi hoặc đơn
    // hoàn tất, nên không dùng lại con số đã tải lúc đăng nhập.
    if (!user?.id) { setLoyaltyPoints(null); return undefined; }
    let active = true;
    const refreshLoyaltyPoints = () => {
      setLoyaltyPoints(null);
      api.get('/loyalty/me')
        .then((balance) => { if (active) setLoyaltyPoints(Number(balance?.points || 0)); })
        .catch(() => { if (active) setLoyaltyPoints(null); });
    };
    refreshLoyaltyPoints();
    window.addEventListener('namthang-loyalty-change', refreshLoyaltyPoints);
    return () => {
      active = false;
      window.removeEventListener('namthang-loyalty-change', refreshLoyaltyPoints);
    };
  }, [user?.id]);
  useEffect(() => {
    const phrases = language === 'en' ? ['Try Matcha', 'Search Vietnamese iced coffee', 'What would you like to drink?'] : ['Thử Matcha', 'Tìm cà phê sữa đá', 'Bạn muốn uống gì hôm nay?'];
    let phrase = 0, position = 0, deleting = false, pause = 0;
    const timer = window.setInterval(() => {
      if (pause) { pause -= 1; return; }
      const text = phrases[phrase];
      if (!deleting) { position += 1; setPlaceholder(text.slice(0, position)); if (position === text.length) { deleting = true; pause = 18; } }
      else if (position <= 1) {
        deleting = false;
        phrase = (phrase + 1) % phrases.length;
        position = 1;
        setPlaceholder(phrases[phrase].slice(0, position));
        pause = 5;
      } else {
        position -= 1;
        setPlaceholder(text.slice(0, position));
      }
    }, 70);
    return () => window.clearInterval(timer);
  }, [language]);
  const changeLanguage = (nextLanguage) => { setLanguage(nextLanguage); setLanguageOpen(false); localStorage.setItem('nam-thang-language', nextLanguage); window.dispatchEvent(new CustomEvent('namthang-language-change', { detail: nextLanguage })); };
  useEffect(() => { api.get('/products', { available: true }).then(setProducts).catch(() => setProducts([])); }, []);
  useEffect(() => {
    const term = searchKey(searchText.trim());
    if (!searchOpen || !term) { setSuggestions([]); return; }
    setSuggestions(products.filter((product) => searchKey(product.name).startsWith(term)).slice(0, 5));
  }, [products, searchOpen, searchText]);
  useEffect(() => {
    if (!searchOpen) return undefined;
    const handleOutsidePointer = (event) => {
      if (!searchFormRef.current?.contains(event.target)) closeSearch();
    };
    document.addEventListener('pointerdown', handleOutsidePointer, true);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer, true);
  }, [searchOpen]);

  return (
    <header className="customer-head">
      {searchOpen && <button className="search-dim" type="button" aria-label={language === 'en' ? 'Close search' : 'Đóng tìm kiếm'} onPointerDown={closeSearch} />}
      <NavLink to="/" className="brand brand-plain brand-footer-logo" aria-label="Năm Tháng Coffee">
        <BrandLogo height={66} />
        <span className="customer-brand-wordmark"><b>Năm Tháng</b><small>COFFEE &amp; STORIES</small></span>
      </NavLink>
      <form ref={searchFormRef} className="customer-search" onSubmit={(event) => { event.preventDefault(); const term = searchText.trim(); if (term) navigate(`/menu?q=${encodeURIComponent(term)}`); else navigate('/menu'); closeSearch(); }}>
        <Search size={17} /><input ref={searchInputRef} value={searchText} onChange={(event) => setSearchText(event.target.value)} onFocus={() => setSearchOpen(true)} placeholder={placeholder} aria-label={language === 'en' ? 'Search drinks' : 'Tìm món'} />
        {searchText && <button className="search-clear" type="button" aria-label={language === 'en' ? 'Clear search' : 'Xóa nội dung tìm kiếm'} onClick={() => { setSearchText(''); setSuggestions([]); }}><X size={16} /></button>}
        {searchOpen && searchText.trim() && <div className="search-suggestions">{suggestions.length ? suggestions.map((product) => <button type="button" key={product.id} onMouseDown={(event) => event.preventDefault()} onClick={() => { setSearchText(product.name); navigate(`/menu?q=${encodeURIComponent(product.name)}`); setSearchOpen(false); }}><span>{product.name}</span><small>{product.categoryName || product.category?.name || (language === 'en' ? 'Menu' : 'Thực đơn')}</small></button>) : <p>{language === 'en' ? 'No matching drinks found.' : 'Không tìm thấy món phù hợp.'}</p>}</div>}
      </form>
      <nav>
        <NavLink to="/" end>
          {language === 'en' ? 'Home' : 'Trang chủ'}
        </NavLink>
        <NavLink to="/menu">{language === 'en' ? 'Menu' : 'Thực đơn'}</NavLink>
        <NavLink to="/dat-ban">{language === 'en' ? 'Book a table' : 'Đặt bàn'}</NavLink>
        <NavLink to="/cau-chuyen-nam-thang">{language === 'en' ? 'About us' : 'Về chúng tôi'}</NavLink>
        <NavLink to="/khong-gian-quan">{language === 'en' ? 'Our space' : 'Không gian quán'}</NavLink>
        <NavLink to="/khuyen-mai">{language === 'en' ? 'Offers' : 'Khuyến mãi'}</NavLink>
        <NavLink to="/chinh-sach-doi-tra">{language === 'en' ? 'Return policy' : 'Chính sách đổi trả'}</NavLink>
        <div className="language-picker"><button type="button" className="lang-btn" onClick={() => setLanguageOpen((open) => !open)}>{language === 'en' ? 'EN' : 'VI'}⌄</button>{languageOpen && <div className="language-options"><button type="button" onClick={() => changeLanguage('vi')}>VI&nbsp; {language === 'en' ? 'Vietnamese' : 'Tiếng Việt'}</button><button type="button" onClick={() => changeLanguage('en')}>EN&nbsp; English</button></div>}</div>
      </nav>
      <div className="head-actions">
        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={mobileNavOpen ? (language === 'en' ? 'Close navigation' : 'Đóng menu điều hướng') : (language === 'en' ? 'Open navigation' : 'Mở menu điều hướng')}
          aria-expanded={mobileNavOpen}
          onClick={() => { setMobileNavOpen((open) => !open); setAccountOpen(false); }}
        >
          {mobileNavOpen ? <X size={20} /> : <Menu size={21} />}
        </button>
        {user ? (
          <>
            <div className="account-menu">
              <button className="account-menu-trigger" onClick={() => { setAccountOpen((open) => !open); window.dispatchEvent(new Event('namthang-loyalty-change')); }} title={user.fullName} aria-label={language === 'en' ? 'Open account menu' : 'Mở menu tài khoản'} aria-expanded={accountOpen}>
                <b className="account-initial" aria-hidden="true">{accountInitial}</b><span><b>{user.fullName || user.username}</b><small>{user.username ? `@${user.username}` : (language === 'en' ? 'Account' : 'Tài khoản')}</small></span>
              </button>
              {accountOpen && <div className="account-dropdown">
                <div className="account-dropdown-user"><span>{accountInitial}</span><div><b>{accountName}</b><small>{user.email}</small></div></div>
                <button onClick={() => { navigate('/tai-khoan'); setAccountOpen(false); }}><Settings size={16} /> {language === 'en' ? 'Account settings' : 'Thông tin & cài đặt'}</button>
                <button onClick={() => { navigate('/diem-nam-thang'); setAccountOpen(false); }}><Gift size={16} /> {language === 'en' ? 'Năm Tháng points' : 'Điểm Năm Tháng'}{loyaltyPoints !== null ? ` · ${loyaltyPoints.toLocaleString(language === 'en' ? 'en-US' : 'vi-VN')} ${language === 'en' ? 'points' : 'điểm'}` : ''}</button>
                {STAFF_HOME[user.role] && <button onClick={() => { navigate(STAFF_HOME[user.role]); setAccountOpen(false); }}><LayoutDashboard size={16} /> {language === 'en' ? (user.role === 'OWNER' ? 'Management dashboard' : user.role === 'MANAGER' ? 'Management workspace' : 'Staff workspace') : (user.role === 'OWNER' ? 'Trở về trang quản trị' : user.role === 'MANAGER' ? 'Trở về trang quản lý' : 'Trở về trang làm việc')}</button>}
                <button className="account-dropdown-logout" onClick={() => { setAccountOpen(false); logout(); navigate('/'); }}><LogOut size={16} /> {language === 'en' ? 'Sign out' : 'Đăng xuất'}</button>
              </div>}
            </div>
          </>
        ) : (
            <button className="account-entry" aria-label={language === 'en' ? 'Sign in' : 'Đăng nhập'} onClick={() => navigate('/dang-nhap', {state: {from: {pathname: location.pathname + location.search}}})}>
            <User size={17} /><span><b>{language === 'en' ? 'Account' : 'Tài khoản'}</b><small>{language === 'en' ? 'Sign in' : 'Đăng nhập'}</small></span>
          </button>
        )}
        <button className="bag customer-bag" onClick={() => navigate('/gio-hang')} aria-label={language === 'en' ? 'Shopping cart' : 'Giỏ hàng'}>
          <ShoppingBag size={15} />
          {count}
        </button>
      </div>
      {mobileNavOpen && (
        <>
          <button className="mobile-menu-backdrop" type="button" aria-label={language === 'en' ? 'Close navigation' : 'Đóng menu điều hướng'} onClick={() => setMobileNavOpen(false)} />
          <div className="mobile-customer-nav" aria-label={language === 'en' ? 'Mobile navigation' : 'Điều hướng trên điện thoại'}>
            <NavLink to="/" end onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Home' : 'Trang chủ'}</NavLink>
            <NavLink to="/menu" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Menu' : 'Thực đơn'}</NavLink>
            <NavLink to="/dat-ban" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Book a table' : 'Đặt bàn'}</NavLink>
            <NavLink to="/cau-chuyen-nam-thang" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'About us' : 'Về chúng tôi'}</NavLink>
            <NavLink to="/khong-gian-quan" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Our space' : 'Không gian quán'}</NavLink>
            <NavLink to="/khuyen-mai" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Offers' : 'Khuyến mãi'}</NavLink>
            <NavLink to="/chinh-sach-doi-tra" onClick={() => setMobileNavOpen(false)}>{language === 'en' ? 'Return policy' : 'Chính sách đổi trả'}</NavLink>
            <div className="mobile-language-actions">
              <span>{language === 'en' ? 'Language' : 'Ngôn ngữ'}</span>
              <button type="button" className={language === 'vi' ? 'active' : ''} onClick={() => changeLanguage('vi')}>Tiếng Việt</button>
              <button type="button" className={language === 'en' ? 'active' : ''} onClick={() => changeLanguage('en')}>English</button>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
