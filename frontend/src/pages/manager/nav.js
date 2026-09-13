import { ClipboardList, Coffee, Gift, LayoutDashboard, LayoutGrid, Package, ReceiptText, Users } from 'lucide-react';

export const MANAGER_NAV = [
  { to: '/quan-ly', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/quan-ly/thuc-don', label: 'Thực đơn', icon: Coffee },
  { to: '/quan-ly/ban', label: 'Bàn', icon: LayoutGrid },
  { to: '/quan-ly/kho', label: 'Kho nguyên liệu', icon: Package },
  { to: '/quan-ly/khuyen-mai', label: 'Khuyến mãi', icon: Gift },
  { to: '/quan-ly/nhan-su', label: 'Nhân sự', icon: Users, ownerOnly: true },
  { to: '/pha-che', label: 'Theo dõi pha chế', icon: ClipboardList, ownerOnly: true },
  { to: '/thu-ngan', label: 'Theo dõi thanh toán', icon: ReceiptText, ownerOnly: true, end: true },
  { to: '/thu-ngan/ban', label: 'Theo dõi phục vụ & bàn', icon: LayoutGrid, ownerOnly: true, end: true },
  { to: '/kho', label: 'Nhập kho thực tế', icon: Package, ownerOnly: true, end: true },
];
