# Tài khoản demo & thao tác chính

Tất cả tài khoản demo dưới đây dùng chung mật khẩu: **`demo123`**

Đăng nhập bằng email (không phải username) ở trang đăng nhập của ứng dụng.

## 1. Danh sách tài khoản

| Vai trò | Email | Tên hiển thị | Dùng để |
|---|---|---|---|
| Chủ quán | `owner@namthang.local` | Chủ quán Năm Tháng | Các chức năng của Quản lý và quản lý tài khoản nhân viên, phân quyền |
| Quản lý | `manager@namthang.local` | Chị Quản lý | Dashboard doanh thu, quản lý menu/kho/khuyến mãi/bàn; xem khách hàng và kiểm duyệt kỷ niệm |
| Pha chế | `barista@namthang.local` | Minh Pha chế | Xem và xử lý hàng đợi pha chế |
| Thu ngân / Phục vụ | `cashier@namthang.local` | An Thu ngân | Quản lý bàn, tạo đơn hộ khách, xác nhận thanh toán (vai trò phục vụ đã gộp chung với thu ngân) |
| Khách hàng | `khach@namthang.local` | Khách Demo | Đặt món, đặt bàn, theo dõi đơn, tích/đổi điểm |

Ngoài ra còn 4 tài khoản khách hàng phụ dùng để có sẵn dữ liệu mẫu (đánh giá, kỷ niệm...): `minhanh@namthang.local`, `thaovy@namthang.local`, `quanghuy@namthang.local`, `khanhlinh@namthang.local` — cùng mật khẩu `demo123`.

> Muốn đăng ký thêm tài khoản khách hàng mới: dùng chức năng "Đăng ký" ngay trên trang, không cần tài khoản demo.

## 2. Thao tác chính theo từng vai trò

### Khách hàng (`khach@namthang.local`)
- Xem thực đơn, tìm món theo tên/danh mục, xem chi tiết + chọn topping.
- Đặt món uống tại quán (chọn bàn hoặc quét mã bàn), hoặc đặt mang về/giao hàng.
- Thanh toán: tiền mặt hoặc VNPay.
- Theo dõi trạng thái đơn theo thời gian thực (đang pha chế → sẵn sàng → đã phục vụ).
- Đặt bàn trước theo khung giờ, đổi bàn, hủy đặt.
- Xem điểm tích lũy, dùng điểm đổi giảm giá khi thanh toán.
- Trò chuyện với AI hỗ trợ (góc dưới màn hình) — gợi ý món, trả lời câu hỏi về quán.

### Pha chế (`barista@namthang.local`)
- Xem hàng đợi các món cần pha theo thứ tự đơn.
- Chuyển trạng thái món: đang pha → sẵn sàng.

### Thu ngân / Phục vụ (`cashier@namthang.local`)
- Xem sơ đồ toàn bộ bàn theo trạng thái (trống / đang sử dụng / đã giữ chỗ...).
- Tạo đơn hộ khách tại bàn (đơn vãng lai không đặt trước).
- Xác nhận khách đến cho lượt đặt bàn trước.
- Đánh dấu đã phục vụ, đặt lại bàn sau khi khách rời.
- Xác nhận thanh toán tiền mặt tại quầy cho các đơn chưa thanh toán online.

### Quản lý (`manager@namthang.local`)
- **Tổng quan**: doanh thu hôm nay/tuần này/tháng này, biểu đồ doanh thu theo ngày, món bán chạy/bán chậm, giờ cao điểm, tình hình vận hành theo thời gian thực.
- **Thực đơn**: thêm/sửa/xóa danh mục, món, topping, giá.
- **Bàn**: thêm/sửa số bàn, sức chứa, khu vực.
- **Kho nguyên liệu**: theo dõi tồn kho, cảnh báo sắp hết hàng.
- **Khuyến mãi**: tạo mã giảm giá, thiết lập điều kiện áp dụng.
- **Khách hàng**: xem danh sách khách, lịch sử đơn, điểm tích lũy.
- **Kiểm duyệt kỷ niệm**: duyệt nội dung khách hàng chia sẻ với chatbot AI trước khi lưu làm dữ liệu ghi nhớ.

### Chủ quán (`owner@namthang.local`)
Có toàn bộ quyền của Quản lý ở trên, cộng thêm:
- **Nhân sự**: tạo tài khoản nhân viên, phân vai trò (Pha chế/Thu ngân/Quản lý).
- **Theo dõi pha chế / Theo dõi thanh toán / Theo dõi phục vụ & bàn**: xem trực tiếp màn hình làm việc của Pha chế và Thu ngân để giám sát vận hành mà không cần đăng nhập tài khoản đó.
