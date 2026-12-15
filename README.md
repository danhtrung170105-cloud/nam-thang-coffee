# Năm Tháng Coffee

Hệ thống quản lý quán cà phê (đề tài "Quản lý quán cà phê") — kiến trúc microservices: frontend React/Vite + 8 service Spring Boot (Java 21) giao tiếp qua REST nội bộ và Kafka, dữ liệu lưu Postgres (mỗi service 1 DB logic riêng), cache/rate-limit qua Redis.

Các service: `identity-service` (đăng nhập/JWT/phân quyền), `catalog-service` (menu, danh mục, topping), `order-service` (đơn hàng, bàn, đặt bàn, dashboard), `inventory-service` (kho nguyên liệu), `loyalty-service` (điểm tích lũy), `payment-service` (VNPay), `realtime-service` (WebSocket/STOMP), `ai-service` (chatbot AI, RAG).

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

Script luôn dùng nhóm Docker chính `nam-thang-coffee-main`, không tạo nhóm
`namthang-e2e`. Script `./e2e-local-check.ps1` cũng mặc định kiểm tra API chính ở
`http://127.0.0.1:8000/api` (có tạo đơn thử, nhập kho và đặt bàn trên dữ liệu hiện tại).
File `docker-compose.e2e-local.yml` chỉ dùng khi chủ động cần môi trường thử riêng.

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

Các backend cần cùng biến bí mật `INTERNAL_API_TOKEN` để xác thực REST nội bộ.
`start-demo-local.ps1` tự tạo khóa ngẫu nhiên trong `.env` nếu chưa có và giữ lại
qua các lần chạy. Nếu chạy Compose trực tiếp hoặc deploy riêng các service,
cần cấu hình cùng giá trị này; thiếu khóa thì API nội bộ từ chối truy cập.
Khóa này chỉ đặt ở backend, không đưa vào biến `VITE_*` hoặc mã frontend.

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

## Demo QR trên điện thoại cùng Wi-Fi — tự nhận IP (Windows)

Trên máy Windows dùng để demo, cài một lần bằng `./install-demo-network.ps1`.
`start-demo-local.ps1` cũng tự thực hiện bước cài này. Bộ nhận IP chạy ẩn và được đăng ký tại mục Run của người dùng Windows hiện tại; không cần quyền quản trị, không đổi router/IP/firewall và không mở tunnel Internet.

Những lần sau: kết nối máy tính và điện thoại cùng Wi-Fi, bật Docker, chờ hệ thống sẵn sàng, rồi mở `http://localhost:5180/quan-ly/ban`. Mã QR trên trang tự lấy IP Wi-Fi hiện tại, không cần nhập địa chỉ hay bấm tạo lại. Bộ nhận IP và trang quản lý kiểm tra khoảng 5 giây/lần; sau khi đổi mạng có thể mất khoảng 10 giây để QR mới xuất hiện.

QR đang hiển thị sẽ tự được tạo lại; ảnh đã tải/in từ mạng cũ không thể tự thay nội dung. Hãy quét QR hiện trên trang quản lý trong buổi demo. Wi-Fi phải cho phép các thiết bị kết nối trực tiếp với nhau; mạng khách có cách ly thiết bị không phù hợp với kiểu demo LAN này.

Bộ nhận IP ghi duy nhất địa chỉ web và thời gian vào `work/runtime/lan.json`. Docker chỉ đọc thư mục runtime đó qua mount read-only; Nginx trả JSON với `Cache-Control: no-store`. Không đọc địa chỉ cũ từ localStorage hoặc từ bundle được build trước đó. Nếu chưa nhận được mạng, trang localhost chờ địa chỉ thay vì phát QR localhost sai.

Gỡ tự chạy khi không cần nữa: `./install-demo-network.ps1 -Uninstall`.
Nếu di chuyển mã nguồn sang thư mục khác hoặc sang máy Windows khác, chạy installer tại thư mục mới một lần.

Kiểm thử phần chọn địa chỉ: `node --test qa/qr-network.test.mjs`.
