package vn.namthang.order.domain;

/**
 * Các vai trò mà order-service dùng để kiểm tra luồng chuyển trạng thái đơn.
 *
 * identity-service là nguồn xác thực; service này giữ enum cục bộ để không tạo
 * phụ thuộc mã nguồn trực tiếp giữa các microservice.
 */
public enum Role {
  CUSTOMER, STAFF, BARISTA, CASHIER, MANAGER, OWNER
}
