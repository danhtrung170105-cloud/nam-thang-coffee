# Năm Tháng Coffee

Hệ thống quản lý quán cà phê (đề tài "Quản lý quán cà phê") — kiến trúc microservices: frontend React/Vite + 8 service Spring Boot (Java 21) giao tiếp qua REST nội bộ và Kafka, dữ liệu lưu Postgres (mỗi service 1 DB logic riêng), cache/rate-limit qua Redis.

Các service: `identity-service` (đăng nhập/JWT/phân quyền), `catalog-service` (menu, danh mục, topping), `order-service` (đơn hàng, bàn, đặt bàn, dashboard), `inventory-service` (kho nguyên liệu), `loyalty-service` (điểm tích lũy), `payment-service` (VNPay/ZaloPay), `realtime-service` (WebSocket/STOMP), `ai-service` (chatbot AI, RAG).

## 1. Xem nhanh bản đã triển khai (không cần cài gì)

Ứng dụng đang chạy thật trên Render (backend) + Vercel (frontend):

- Frontend: https://nam-thang-coffee.vercel.app
- Tài khoản demo để đăng nhập thử: xem file `TAI_KHOAN_DEMO.md`.

Đây là cách nhanh nhất để chấm/xem chương trình demo mà không cần cài đặt gì.

## 2. Chạy local bằng Docker (khuyến nghị nếu muốn chạy trên máy)

Yêu cầu: Docker Desktop đã cài và đang chạy.

Trên Windows, cách thuận tiện nhất để demo dự phòng là chạy script sau trong PowerShell:

```powershell
.\start-demo-local.ps1 -Rebuild
```

Script tự kiểm tra Docker Desktop, tạo `.env` local từ mẫu nếu thiếu, khởi động Compose,
chờ frontend/API Gateway và in sẵn link demo. Các lần sau chỉ cần chạy
`.\start-demo-local.ps1` để dùng lại image đã build. Script không xóa dữ liệu demo.

Hoặc chạy trực tiếp bằng Docker Compose:

```bash
docker compose -f docker-compose.microservices.yml up --build
```

Lệnh trên dựng toàn bộ: Postgres, Redis, Kafka (KRaft mode), Kong API Gateway, 8 service Spring Boot, và frontend. Lần đầu chạy sẽ mất vài phút để build các service Java.

Sau khi lên xong:

| Thành phần | Địa chỉ |
|---|---|
| Frontend | http://localhost:5180 |
| API Gateway (Kong, entrypoint cho frontend) | http://localhost:8000 |
| Kong Admin API (chỉ để debug route) | http://localhost:8001 |
| identity-service | http://localhost:8081 |
| catalog-service | http://localhost:8082 |
| order-service | http://localhost:8083 |
| inventory-service | http://localhost:8084 |
| loyalty-service | http://localhost:8085 |
| payment-service | http://localhost:8086 |
| ai-service | http://localhost:8087 |
| realtime-service | http://localhost:8088 |
| Postgres | localhost:5432 (user/pass: `namthang`/`namthang`) |
| Redis | localhost:6379 |

Tắt toàn bộ: `docker compose -f docker-compose.microservices.yml down` (thêm `-v` nếu muốn xóa luôn dữ liệu Postgres đã tạo).

Một số tính năng cần khóa API thật mới hoạt động đầy đủ (thanh toán VNPay, chatbot AI) — nếu không cấu hình, các tính năng này tự tắt an toàn (báo lỗi rõ ràng thay vì crash), phần còn lại của hệ thống vẫn chạy bình thường. Muốn bật đầy đủ thì tạo file `.env` ở thư mục gốc (cùng cấp `docker-compose.microservices.yml`) với các biến: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `GEMINI_API_KEY`, `VOYAGE_API_KEY` — xem tên đầy đủ các biến trong phần `environment` của từng service ở `docker-compose.microservices.yml`.

## 3. Chạy từng service riêng lẻ (không dùng Docker)

Yêu cầu: Java 21 + Maven, Node.js 20, và tự cài Postgres 16 (khuyến khích bản có pgvector cho ai-service) + Redis + Kafka.

Backend — với mỗi service trong `services/`:

```bash
cd services/<ten-service>
mvn spring-boot:run
```

Cần cấu hình biến môi trường tương ứng cho từng service (xem `src/main/resources/application.yml` của service đó để biết tên biến và giá trị mặc định).

Frontend:

```bash
cd frontend
npm install
cp .env.example .env   # rồi chỉnh VITE_API_URL trỏ đúng gateway/service đang chạy
npm run dev
```

## 4. Cấu trúc thư mục

```
frontend/            Ứng dụng React/Vite (khách hàng + nhân viên + quản lý)
services/             8 service Spring Boot, mỗi thư mục con là 1 service độc lập
gateway/              Cấu hình Kong API Gateway (dùng khi chạy local qua Docker)
infra/                Script khởi tạo Postgres (tạo các DB logic riêng cho từng service)
docker-compose.microservices.yml   Dựng toàn bộ hệ thống bằng Docker
```

## 5. Tài liệu liên quan

- `TAI_KHOAN_DEMO.md` — danh sách tài khoản demo theo từng vai trò + thao tác chính.
