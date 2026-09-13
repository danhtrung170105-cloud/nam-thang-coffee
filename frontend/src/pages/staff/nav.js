import { ClipboardList, LayoutGrid, Package, Receipt } from 'lucide-react';
import { MANAGER_NAV } from '../manager/nav';

// Mỗi vai trò có đúng một menu vận hành. Mọi trang dùng lại hàm này để khi
// chuyển từ thanh toán sang nhập kho hoặc phục vụ, thanh bên không bị đổi mục.
export const CASHIER_NAV = [
  { to: '/thu-ngan', label: 'Thanh toán', icon: Receipt, end: true },
  { to: '/thu-ngan/ban', label: 'Phục vụ & bàn', icon: LayoutGrid, end: true },
  { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
];

export const BARISTA_NAV = [
  { to: '/pha-che', label: 'Hàng chờ pha chế', icon: ClipboardList, end: true },
  { to: '/kho', label: 'Nhập kho', icon: Package, end: true },
];

export function staffNavForRole(role) {
  if (role === 'OWNER' || role === 'MANAGER') return MANAGER_NAV;
  if (role === 'BARISTA') return BARISTA_NAV;
  return CASHIER_NAV;
}
