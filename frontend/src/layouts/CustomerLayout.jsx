import { Navigate, Outlet } from 'react-router-dom';
import CustomerHeader from '../components/CustomerHeader';
import Footer from '../components/Footer';
import FloatingActions from '../components/FloatingActions';
import RouteBeans from '../components/RouteBeans';
import { useAuth } from '../context/AuthContext';

const CUSTOMER_EXPERIENCE_ROLES = new Set(['CUSTOMER', 'MANAGER', 'OWNER']);
const STAFF_HOME = { BARISTA: '/pha-che', CASHIER: '/thu-ngan', STAFF: '/thu-ngan/ban' };

export default function CustomerLayout() {
  const { user, loading } = useAuth();
  if (loading) return null;
  // Chủ quán/quản lý có thể trải nghiệm toàn bộ luồng khách để kiểm tra hệ thống.
  // Nhân viên vận hành không được đi vào khu khách hàng qua URL trực tiếp.
  if (user && !CUSTOMER_EXPERIENCE_ROLES.has(user.role)) {
    return <Navigate to={STAFF_HOME[user.role] || '/dang-nhap'} replace />;
  }
  return (
    <>
      <CustomerHeader />
      <main>
        <Outlet />
      </main>
      <RouteBeans />
      <Footer />
      <FloatingActions />
    </>
  );
}
