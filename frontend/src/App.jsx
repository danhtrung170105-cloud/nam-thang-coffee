import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api } from './lib/api';
import CustomerLayout from './layouts/CustomerLayout';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import Register from './pages/Register';
import SocialCallback from './pages/SocialCallback';
import Menu from './pages/customer/Menu';
import ProductDetail from './pages/customer/ProductDetail';
import Cart from './pages/customer/Cart';
import Checkout from './pages/customer/Checkout';
import OrderTracking from './pages/customer/OrderTracking';
import MyOrders from './pages/customer/MyOrders';
import Account from './pages/customer/Account';
import LoyaltyProgram from './pages/customer/LoyaltyProgram';
import AiAssistant from './pages/customer/AiAssistant';
import TableEntry from './pages/customer/TableEntry';
import NamThangStory from './pages/customer/NamThangStory';
import NewsArticle from './pages/customer/NewsArticle';
import MemoryArticle from './pages/customer/MemoryArticle';
import TableReservation from './pages/customer/TableReservation';
import VnPayReturn from './pages/customer/VnPayReturn';
import ReturnPolicy from './pages/customer/ReturnPolicy';
import CafeSpaces from './pages/customer/CafeSpaces';
import Promotions from './pages/customer/Promotions';

import WaiterTables from './pages/staff/WaiterTables';
import StaffOrder from './pages/staff/StaffOrder';
import BaristaQueue from './pages/staff/BaristaQueue';
import CashierPayments from './pages/staff/CashierPayments';
import InventoryRestock from './pages/staff/InventoryRestock';

import Dashboard from './pages/manager/Dashboard';
import MenuManagement from './pages/manager/MenuManagement';
import TableManagement from './pages/manager/TableManagement';
import InventoryManagement from './pages/manager/InventoryManagement';
import PromotionManagement from './pages/manager/PromotionManagement';
import StaffManagement from './pages/manager/StaffManagement';
import CustomerManagement from './pages/manager/CustomerManagement';
import MemoryModeration from './pages/manager/MemoryModeration';

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Chạy nền, không làm chậm màn hình đầu tiên; mục tiêu là service Order đã sẵn sàng
    // khi khách hoàn tất chọn món và tới checkout.
    Promise.allSettled([api.warmOrderService(), api.warmCatalogService()]);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <Routes>
      <Route path="/customer" element={<Navigate to="/" replace />} />
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/menu/:id" element={<ProductDetail />} />
        <Route path="/dat-ban" element={<TableReservation />} />
        <Route path="/gio-hang" element={<Cart />} />
        <Route path="/thanh-toan" element={<Checkout />} />
        <Route path="/don-hang/:code" element={<OrderTracking />} />
        <Route path="/ban/:code" element={<TableEntry />} />
        <Route path="/ai" element={<AiAssistant />} />
        <Route path="/cau-chuyen-nam-thang" element={<NamThangStory />} />
        <Route path="/khong-gian-quan" element={<CafeSpaces />} />
        <Route path="/khuyen-mai" element={<Promotions />} />
        <Route path="/tin-tuc/:slug" element={<NewsArticle />} />
        <Route path="/ky-niem/:id" element={<MemoryArticle />} />
        <Route path="/vnpay-return" element={<VnPayReturn />} />
        <Route path="/chinh-sach-doi-tra" element={<ReturnPolicy />} />
        <Route
          path="/don-hang-cua-toi"
          element={
            <ProtectedRoute roles={['CUSTOMER', 'BARISTA', 'CASHIER', 'MANAGER', 'OWNER']}>
              <MyOrders />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tai-khoan"
          element={
            <ProtectedRoute roles={['CUSTOMER', 'BARISTA', 'CASHIER', 'MANAGER', 'OWNER']}>
              <Account />
            </ProtectedRoute>
          }
        />
        <Route
          path="/diem-nam-thang"
          element={
            <ProtectedRoute roles={['CUSTOMER', 'BARISTA', 'CASHIER', 'MANAGER', 'OWNER']}>
              <LoyaltyProgram />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="/dang-nhap" element={<Login />} />
      <Route path="/quen-mat-khau" element={<ForgotPassword />} />
      <Route path="/dang-ky" element={<Register />} />
      <Route path="/auth/social/callback" element={<SocialCallback />} />

      <Route
        path="/nhan-vien"
        element={
          <ProtectedRoute roles={['CASHIER']}>
            <Navigate to="/thu-ngan/ban" replace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pha-che"
        element={
          <ProtectedRoute roles={['BARISTA', 'OWNER']}>
            <BaristaQueue />
          </ProtectedRoute>
        }
      />
      <Route
        path="/thu-ngan"
        element={
          <ProtectedRoute roles={['CASHIER', 'OWNER']}>
            <CashierPayments />
          </ProtectedRoute>
        }
      />
      <Route
        path="/thu-ngan/ban"
        element={
          <ProtectedRoute roles={['CASHIER', 'OWNER']}>
            <WaiterTables />
          </ProtectedRoute>
        }
      />
      <Route path="/thu-ngan/tao-don/:code" element={<ProtectedRoute roles={['CASHIER', 'MANAGER', 'OWNER']}><StaffOrder /></ProtectedRoute>} />
      <Route
        path="/kho"
        element={
          <ProtectedRoute roles={['BARISTA', 'CASHIER', 'MANAGER', 'OWNER']}>
            <InventoryRestock />
          </ProtectedRoute>
        }
      />

      <Route
        path="/quan-ly"
        element={
            <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/thuc-don"
        element={
            <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <MenuManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/ban"
        element={
            <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <TableManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/kho"
        element={
            <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <InventoryManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/khuyen-mai"
        element={
            <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <PromotionManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/nhan-su"
        element={
            <ProtectedRoute roles={['OWNER']}>
            <StaffManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/khach-hang"
        element={
          <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <CustomerManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/quan-ly/ky-niem"
        element={
          <ProtectedRoute roles={['MANAGER', 'OWNER']}>
            <MemoryModeration />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
