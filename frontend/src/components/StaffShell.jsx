import { NavLink } from 'react-router-dom';
import { LogOut, Monitor } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABEL } from '../lib/format';
import BrandLogo from './BrandLogo';
import NotificationBell from './NotificationBell';

export default function StaffShell({ navItems, children }) {
  const { user, logout } = useAuth();

  return (
    <div className="staff-app">
      <aside className="staff-side">
        <div className="brand brand-plain">
          <BrandLogo height={56} />
          <div className="staff-brand-copy"><b>Năm Tháng</b><span>COFFEE MANAGEMENT</span></div>
        </div>
        <p className="label">Điều hướng</p>
        {navItems.filter((item) => !item.ownerOnly || user?.role === 'OWNER').map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-btn${isActive ? ' active' : ''}`}>
            <item.icon size={17} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <div className="side-bottom">
          <NavLink to="/" className="nav-btn">
            <Monitor size={17} />
            <span>Giao diện người dùng</span>
          </NavLink>
          <button className="nav-btn" onClick={logout}>
            <LogOut size={17} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
      <div className="work-area">
        <div className="staff-topbar">
          <span className="badge-role">{ROLE_LABEL[user?.role]}</span>
          <NotificationBell />
        </div>
        {children}
      </div>
    </div>
  );
}
