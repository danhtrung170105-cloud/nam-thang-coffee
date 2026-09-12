import { Coffee, Gift, LayoutDashboard, LayoutGrid, Package, Users } from 'lucide-react';

export const MANAGER_NAV = [
  { to: '/quan-ly', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/quan-ly/thuc-don', label: 'Thực đơn', icon: Coffee },
  { to: '/quan-ly/ban', label: 'Bàn', icon: LayoutGrid },
  { to: '/quan-ly/kho', label: 'Kho nguyên liệu', icon: Package },
  { to: '/quan-ly/khuyen-mai', label: 'Khuyến mãi', icon: Gift },
  { to: '/quan-ly/nhan-su', label: 'Nhân sự', icon: Users, ownerOnly: true },
];
