package vn.namthang.order.domain;

/**
 * MỚI (đặt bàn theo khung giờ): theo dõi trọn vòng đời 1 lượt đặt bàn — khác bản gốc chỉ có
 * cờ boolean "cancelled". CONFIRMED = khách vừa đặt xong (chưa tới quán). CHECKED_IN/USING:
 * gộp làm 1 bước ở TableReservationController.checkIn() vì nghiệp vụ không có thao tác tách
 * riêng giữa "đã điểm danh" và "đang ngồi dùng" — khách check-in xong là coi như đang dùng
 * bàn ngay. PENDING dự phòng cho sau này nếu cần bước duyệt trước khi CONFIRMED.
 */
public enum BookingStatus {
  PENDING, CONFIRMED, CHECKED_IN, USING, COMPLETED, CANCELLED, NO_SHOW
}
