# NamThangCoffee

Hệ thống quản lý và đặt món cà phê: React, Spring Boot, PostgreSQL, Redis, Kafka, Kong và Docker Compose.

## Chạy trên Windows

1. Cài Docker Desktop và bật Linux containers.
2. Sao chép `.env.example` thành `.env.zip-test`, điền khóa VNPay, Gemini, Voyage và `INTERNAL_API_TOKEN` của môi trường riêng.
3. Tạo `vnpay-public/.ngrok.env` với dòng `NGROK_AUTHTOKEN=<token của bạn>`. Cập nhật tên miền ngrok trong `docker-compose.zip-test.yml` và `Khoi-Dong-He-Thong.ps1` cho khớp tài khoản và URL đăng ký VNPay.
4. Khi cài mới, chạy các lệnh sau tại thư mục dự án:

```powershell
docker volume create dacn-nhom10-zip_postgres-data
docker compose --env-file .env.zip-test -p namthangcoffee -f docker-compose.microservices.yml -f docker-compose.zip-test.yml build
```

5. Chạy `Khoi-Dong-He-Thong.cmd`. Mở http://localhost:15180. Giữ cửa sổ khởi động mở để cập nhật địa chỉ QR khi đổi Wi-Fi; điện thoại quét QR cần cùng mạng với máy tính.

Volume mang tên cũ được giữ để dùng lại dữ liệu hiện có. Không xóa volume khi cập nhật mã nguồn.

## Tài khoản demo

Mật khẩu chung: `demo123`. Các email: `owner@namthang.local`, `manager@namthang.local`, `barista@namthang.local`, `cashier@namthang.local`, `khach@namthang.local`.

Khóa thật, dữ liệu runtime và bản sao cơ sở dữ liệu không được đưa lên Git. Thanh toán sử dụng VNPay sandbox.
