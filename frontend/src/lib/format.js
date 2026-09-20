export function formatVnd(amount) {
  const n = Number(amount || 0);
  return n.toLocaleString('vi-VN') + 'đ';
}

export function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

// So sánh theo NGÀY giờ Việt Nam (Asia/Ho_Chi_Minh), không dùng giờ/múi giờ máy khách —
// tránh lệch ngày nếu máy nhân viên đặt sai múi giờ. Dùng để lọc "Sẵn sàng phục vụ" ở
// khu pha chế chỉ hiện đơn của hôm nay, không để đơn tồn đọng nhiều ngày làm rối màn hình.
const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function isTodayVN(value) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  return VN_DATE_FORMATTER.format(d) === VN_DATE_FORMATTER.format(new Date());
}

export const STATUS_LABEL = {
  CREATED: 'Vừa tạo',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang pha chế',
  READY: 'Sẵn sàng',
  SERVED: 'Đã phục vụ',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã huỷ',
};

export const TABLE_STATUS_LABEL = {
  AVAILABLE: 'Trống',
  RESERVED: 'Đã được giữ',
  OCCUPIED: 'Đang sử dụng',
  PAYMENT_PENDING: 'Đang có khách',
  CLEANING: 'Đang dọn dẹp',
  UNAVAILABLE: 'Không thể sử dụng',
};

// MỚI (đặt bàn theo khung giờ): nhãn vòng đời 1 lượt đặt bàn — xem BookingStatus.java.
export const BOOKING_STATUS_LABEL = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  CHECKED_IN: 'Đã đến quán',
  USING: 'Đang sử dụng',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Không đến',
};

export const ORDER_TYPE_LABEL = {
  DINE_IN: 'Uống tại quán',
  TAKEAWAY: 'Mang về',
  DELIVERY: 'Giao tận nơi',
};

// Nguồn nhãn phương thức thanh toán DUY NHẤT — dùng chung cho khách hàng
// (theo dõi đơn), pha chế (phiếu in) và thu ngân, để không lệch chữ giữa các màn hình.
export const PAYMENT_METHOD_LABEL = {
  CASH: 'Tiền mặt',
  QR: 'QR / Chuyển khoản',
  CARD: 'Thẻ',
  VNPAY: 'VNPay',
  MOMO: 'MoMo',
  ZALOPAY: 'ZaloPay',
};

// Khớp với LoyaltyService phía backend: 1 điểm / 10.000đ chi tiêu, 100 điểm đổi được 10.000đ giảm giá.
export const POINTS_PER_DISCOUNT_UNIT = 100;
export const DISCOUNT_PER_100_POINTS = 10000;
export const POINTS_PER_VND = 1 / 10000;

export function discountForPoints(points) {
  return Math.floor((Math.max(0, points) / POINTS_PER_DISCOUNT_UNIT) * DISCOUNT_PER_100_POINTS);
}

export function pointsForOrderTotal(total) {
  return Math.floor(Math.max(0, total) / 10000);
}

export const ROLE_LABEL = {
  CUSTOMER: 'Khách hàng',
  STAFF: 'Thu ngân & phục vụ',
  BARISTA: 'Pha chế',
  CASHIER: 'Thu ngân',
  MANAGER: 'Quản lý',
  OWNER: 'Chủ quán',
};
