import { useEffect, useMemo, useState } from 'react';
import { Gift, Mail, Phone, Search, ShieldCheck, UserRound, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { discountForPoints, formatDateTime, formatVnd } from '../../lib/format';
import { MANAGER_NAV } from './nav';
import './customer-management.css';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ACTIVE', label: 'Đang hoạt động' },
  { key: 'LOCKED', label: 'Đã khoá' },
];

function initialsOf(value) {
  return (value || '?')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
}

export default function CustomerManagement() {
  const { user } = useAuth();
  const { push } = useToast();
  const [customers, setCustomers] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);
  const [orders, setOrders] = useState(null);
  const [ordersError, setOrdersError] = useState(false);

  const load = () => {
    api.get('/users/customers').then(setCustomers).catch(() => setCustomers([]));
  };

  useEffect(load, []);

  const filtered = useMemo(() => {
    if (!customers) return [];
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => filter === 'ALL' || (filter === 'ACTIVE' ? c.active : !c.active))
      .filter((c) => !q || [c.fullName, c.email, c.username, c.phone].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => (b.loyaltyPoints || 0) - (a.loyaltyPoints || 0));
  }, [customers, query, filter]);

  const activeCount = useMemo(() => (customers || []).filter((c) => c.active).length, [customers]);
  const totalPoints = useMemo(() => (customers || []).reduce((sum, c) => sum + (c.loyaltyPoints || 0), 0), [customers]);

  const openDetail = (c) => {
    setSelected(c);
    setOrders(null);
    setOrdersError(false);
    api
      .get('/orders')
      .then((all) => setOrders(all.filter((o) => String(o.customerId) === String(c.id))))
      .catch(() => setOrdersError(true));
  };

  const toggleActive = async (c) => {
    try {
      await api.patch(`/users/${c.id}/active`, null, { active: !c.active });
      push(
        c.active ? `${c.fullName || 'Khách hàng'} đã bị khoá tài khoản.` : `${c.fullName || 'Khách hàng'} đã được mở lại tài khoản.`,
        'success'
      );
      setSelected((cur) => (cur && String(cur.id) === String(c.id) ? { ...cur, active: !c.active } : cur));
      load();
    } catch (err) {
      push(err.message || 'Không thể thay đổi trạng thái tài khoản.', 'error');
    }
  };

  if (customers === null) {
    return (
      <StaffShell navItems={MANAGER_NAV}>
        <Loading />
      </StaffShell>
    );
  }

  const completedOrders = (orders || []).filter((o) => o.status === 'COMPLETED');
  const totalSpent = completedOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top customer-page-heading">
        <div>
          <span className="customer-page-kicker">QUAN HỆ KHÁCH HÀNG</span>
          <h1>Khách hàng</h1>
          <p>Tra cứu thông tin, điểm tích luỹ và lịch sử mua hàng của khách đã đăng ký tài khoản.</p>
        </div>
        <div className="customer-stats">
          <div className="customer-stat">
            <b>{customers.length}</b>
            <span>khách hàng</span>
          </div>
          <div className="customer-stat">
            <b>{activeCount}</b>
            <span>đang hoạt động</span>
          </div>
          <div className="customer-stat">
            <b>{totalPoints.toLocaleString('vi-VN')}</b>
            <span>tổng điểm đang giữ</span>
          </div>
        </div>
      </div>

      <div className="customer-toolbar">
        <div className="admin-customer-search">
          <Search size={16} />
          <input
            placeholder="Tìm theo tên, email, số điện thoại hoặc tên đăng nhập..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="input-clear-btn" onClick={() => setQuery('')} aria-label="Xóa nội dung tìm kiếm" tabIndex={-1}>
              <X size={13} />
            </button>
          )}
        </div>
        <div className="customer-filters">
          {FILTERS.map((f) => (
            <button key={f.key} className={filter === f.key ? 'active' : ''} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <section className="customer-list-card">
        <div className="customer-list-columns" aria-hidden="true">
          <span>KHÁCH HÀNG</span>
          <span>LIÊN HỆ</span>
          <span>ĐIỂM TÍCH LUỸ</span>
          <span>THAM GIA</span>
          <span>TRẠNG THÁI</span>
        </div>
        {filtered.length === 0 ? (
          <p className="customer-empty">
            {customers.length === 0 ? 'Chưa có khách hàng nào đăng ký tài khoản.' : 'Không tìm thấy khách hàng phù hợp.'}
          </p>
        ) : (
          filtered.map((c) => (
            <button className="customer-row" key={c.id} onClick={() => openDetail(c)}>
              <div className="customer-avatar">{initialsOf(c.fullName || c.email)}</div>
              <div className="customer-main">
                <b>{c.fullName || 'Chưa cập nhật tên'}</b>
                <small>@{c.username || 'chưa-cập-nhật'}</small>
              </div>
              <div className="customer-contact">
                <small>
                  <Mail size={12} /> {c.email}
                </small>
                {c.phone && (
                  <small>
                    <Phone size={12} /> {c.phone}
                  </small>
                )}
              </div>
              <div className="customer-points">
                <b>{Number(c.loyaltyPoints || 0).toLocaleString('vi-VN')}</b>
                <span>≈ {formatVnd(discountForPoints(c.loyaltyPoints || 0))}</span>
              </div>
              <span className="customer-joined">{c.createdAt ? formatDateTime(c.createdAt) : '—'}</span>
              <span className={`customer-status ${c.active ? 'is-active' : 'is-inactive'}`}>
                {c.active ? 'Đang hoạt động' : 'Đã khoá'}
              </span>
            </button>
          ))
        )}
      </section>

      {selected && (
        <div className="customer-detail-overlay" role="presentation" onMouseDown={() => setSelected(null)}>
          <section
            className="customer-detail-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-detail-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="customer-detail-heading">
              <div>
                <span className="customer-detail-icon">
                  <UserRound size={18} />
                </span>
                <div>
                  <h2 id="customer-detail-title">{selected.fullName || 'Chưa cập nhật tên'}</h2>
                  <p>
                    @{selected.username || 'chưa-cập-nhật'} · tham gia{' '}
                    {selected.createdAt ? formatDateTime(selected.createdAt) : 'chưa rõ'}
                  </p>
                </div>
              </div>
              <button className="customer-detail-close" onClick={() => setSelected(null)} aria-label="Đóng chi tiết">
                <X size={17} />
              </button>
            </div>

            <div className="customer-detail-grid">
              <div>
                <span>Email</span>
                <b>{selected.email}</b>
              </div>
              <div>
                <span>Số điện thoại</span>
                <b>{selected.phone || 'Chưa cập nhật'}</b>
              </div>
              <div>
                <span>Điểm tích luỹ</span>
                <b>{Number(selected.loyaltyPoints || 0).toLocaleString('vi-VN')} điểm</b>
              </div>
              <div>
                <span>Giá trị quy đổi</span>
                <b>{formatVnd(discountForPoints(selected.loyaltyPoints || 0))}</b>
              </div>
            </div>

            <div className="customer-detail-orders-heading">
              <Gift size={16} />
              <div>
                <h3>Lịch sử mua hàng</h3>
                <p>Tổng hợp từ toàn bộ đơn hàng gắn với tài khoản này.</p>
              </div>
            </div>
            {orders === null && !ordersError && <p className="customer-empty">Đang tải lịch sử đơn hàng...</p>}
            {ordersError && <p className="customer-empty">Không thể tải lịch sử đơn hàng lúc này, vui lòng thử lại.</p>}
            {orders !== null && !ordersError && (
              <>
                <div className="customer-order-summary">
                  <div>
                    <b>{orders.length}</b>
                    <span>đơn đã đặt</span>
                  </div>
                  <div>
                    <b>{completedOrders.length}</b>
                    <span>đơn hoàn tất</span>
                  </div>
                  <div>
                    <b>{formatVnd(totalSpent)}</b>
                    <span>tổng chi tiêu</span>
                  </div>
                </div>
                {orders.length === 0 ? (
                  <p className="customer-empty">Khách hàng chưa đặt đơn nào.</p>
                ) : (
                  <div className="customer-order-list">
                    {orders
                      .slice()
                      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                      .slice(0, 8)
                      .map((o) => (
                        <div className="customer-order-row" key={o.id}>
                          <div>
                            <b>#{o.code}</b>
                            <small>{formatDateTime(o.createdAt)}</small>
                          </div>
                          <span>{formatVnd(o.total)}</span>
                        </div>
                      ))}
                  </div>
                )}
              </>
            )}

            {user?.role === 'OWNER' && String(selected.id) !== String(user?.id) && (
              <div className="customer-detail-actions">
                <button className={selected.active ? 'danger' : ''} onClick={() => toggleActive(selected)}>
                  <ShieldCheck size={15} /> {selected.active ? 'Khoá tài khoản' : 'Mở lại tài khoản'}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </StaffShell>
  );
}
