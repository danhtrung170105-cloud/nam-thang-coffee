import { Link, useLocation } from 'react-router-dom';

const pageCopy = {
  '/dat-ban': ['Đặt bàn', 'Tính năng đặt bàn đang được hoàn thiện. Bạn vẫn có thể liên hệ trực tiếp với quán để giữ chỗ.'],
  '/cau-chuyen-nam-thang': ['Câu chuyện Năm Tháng', 'Một nơi để chậm lại, gặp gỡ và lưu giữ những kỷ niệm nhỏ.'],
  '/quan-ly/khuyen-mai': ['Quản lý khuyến mãi', 'Màn hình quản lý chương trình khuyến mãi đang được hoàn thiện.'],
};

export default function PlaceholderPage() {
  const { pathname } = useLocation();
  const [title, description] = pageCopy[pathname] || ['Năm Tháng Coffee', 'Nội dung đang được cập nhật.'];
  return <section className="panel" style={{ maxWidth: 760, margin: '48px auto' }}><h1>{title}</h1><p className="muted">{description}</p><Link className="btn" to="/">Về trang chủ</Link></section>;
}
