# NamThangCoffee — bản microservices

Đây là bản viết lại theo kiến trúc phân tán của dự án `NamThangCoffee` gốc (đồ án/báo cáo
tốt nghiệp), **nằm song song** với `backend/` và `frontend/` gốc — không xoá, không sửa gì
trong 2 thư mục đó. Đọc `ARCHITECTURE.md` trước để hiểu toàn bộ quyết định thiết kế, lý do
tách service, và **đặc biệt là mục 9** — 3 file bị tôi suy luận lại vì lỗi đồng bộ, bạn PHẢI
đối chiếu lại trước khi dùng cho báo cáo.

## Công nghệ đã dùng (đối chiếu với yêu cầu ban đầu)

| Công nghệ | Ở đâu | Vai trò |
|---|---|---|
| React | `frontend/` | Giao diện — **không đổi UI**, chỉ thêm refresh-token vào `lib/api.js`/`AuthContext.jsx` |
| Spring Boot | `services/*` | 8 service độc lập, Java 21 |
| PostgreSQL | `infra/postgres-init` | 6 database logic, database-per-service |
| Microservices | `services/*` | Tách thật theo domain, không JOIN chéo DB |
| Kong | `gateway/kong.yml` | API Gateway, định tuyến + rate-limiting |
| Kafka | `order-service`, `loyalty-service`, `realtime-service` | Sự kiện đơn hàng/bàn bất đồng bộ |
| Redis | `identity-service` | Refresh token store + chống brute-force login |
| Docker | mọi `services/*/Dockerfile`, `docker-compose.microservices.yml` | Đóng gói + chạy local |
| Kubernetes | `k8s/` | Triển khai lên cluster |
| AI Chatbot/RAG | `ai-service` | RAG thật: pgvector + Voyage AI embedding + retrieval top-K + Anthropic Claude |

## Chạy nhanh bằng Docker Compose

```bash
cd msvc
cp frontend/.env.example frontend/.env   # tuỳ chọn, chỉ cần khi chạy `npm run dev` thủ công
docker compose -f docker-compose.microservices.yml up --build
```

Đợi các container khởi động xong (lần đầu build image Java hơi lâu, ~5-10 phút tuỳ máy):

- Frontend: http://localhost:5180
- API (qua Kong): http://localhost:8000/api
- Kong Admin API (chỉ để debug route, không public khi deploy thật): http://localhost:8001
- Kong Admin: `curl http://localhost:8001/routes` để xem toàn bộ route đã nạp

### Biến môi trường tuỳ chọn (đặt trong file `.env` cạnh `docker-compose.microservices.yml`)

```
JWT_SECRET=doi-chuoi-nay-truoc-khi-deploy-that
ANTHROPIC_API_KEY=sk-ant-...        # để trống -> AI rơi xuống bộ trả lời rule-based
VOYAGE_API_KEY=pa-...               # để trống -> RAG dùng embedding băm cục bộ (vẫn chạy được, kém chính xác hơn)
VNPAY_TMN_CODE=...                  # để trống -> nút "Thanh toán VNPay" báo lỗi rõ ràng thay vì tạo link sai
VNPAY_HASH_SECRET=...
MOMO_PARTNER_CODE=...                # Merchant của Năm Tháng (sandbox hoặc production)
MOMO_ACCESS_KEY=...
MOMO_SECRET_KEY=...
MOMO_IPN_URL=https://<payment-domain>/api/payments/momo/ipn
MOMO_REDIRECT_URL=https://<frontend-domain>/thanh-toan
ZALOPAY_APP_ID=...
ZALOPAY_KEY1=...
ZALOPAY_KEY2=...
ZALOPAY_CALLBACK_URL=https://<payment-domain>/api/payments/zalopay/callback
ZALOPAY_REDIRECT_URL=https://<frontend-domain>/thanh-toan
```

MoMo chỉ đánh dấu đơn đã thanh toán sau khi payment-service kiểm tra HMAC của IPN và so
sánh số tiền với order-service. VNPay vẫn dùng IPN có kiểm chữ ký tương tự. Không đưa các
khóa merchant vào frontend hoặc commit chúng vào Git.

## Chạy trên Kubernetes

```bash
cd msvc
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-secrets.yaml   # NHỚ đổi giá trị mẫu trước khi dùng thật
kubectl apply -f k8s/
```

Build + push image từng service trước (hoặc dùng `docker build` local + `kind load
docker-image` nếu test bằng kind):

```bash
for s in identity-service catalog-service order-service inventory-service loyalty-service payment-service ai-service realtime-service; do
  docker build -t namthang/$s:latest services/$s
done
docker build -t namthang/frontend:latest --build-arg VITE_API_URL=http://<kong-external-ip>:8000/api frontend
```

## Việc BẮT BUỘC phải tự kiểm tra trước khi nộp báo cáo

Sandbox tôi chạy không có mạng ra Maven Central/Docker Hub nên **không tự build/compile
thử được** — xem chi tiết đầy đủ ở `ARCHITECTURE.md` mục 9. Tóm tắt việc cần làm trên máy
bạn, theo thứ tự:

1. `cd services/<tên> && mvn -q -DskipTests compile` cho cả 8 service — bắt lỗi cú
   pháp/import trước tiên.
2. Đối chiếu lại 3 file bị suy luận lại (không đọc được bản gốc do lỗi đồng bộ độ sâu thư
   mục): `services/order-service/.../repo/OrderRepository.java`,
   `services/loyalty-service/.../repo/LoyaltyTransactionRepository.java`,
   `services/catalog-service/.../service/PromotionService.java`.
3. `docker compose -f docker-compose.microservices.yml up --build`, test luồng đầy đủ:
   đăng ký → đăng nhập → xem token tự refresh sau 15 phút (mở DevTools > Network, không
   cần đợi thật 15 phút — sửa tạm `JWT_ACCESS_EXPIRATION_MS` xuống vài chục giây để test
   nhanh) → đặt món (khách vãng lai quét QR không cần đăng nhập) → nhân viên chuyển trạng
   thái đơn (kiểm tra tồn kho tự trừ) → thanh toán → khách xem điểm tích luỹ cộng đúng
   (bất đồng bộ qua Kafka, có thể trễ vài giây) → hỏi trợ lý AI (menu/giờ mở cửa/món bán
   chạy) → quản lý xem "Nhận xét AI".
4. Thử đăng nhập sai mật khẩu 6 lần liên tiếp — lần thứ 6 phải bị chặn "Bạn đã nhập sai quá
   nhiều lần" (rate-limit theo email trong Redis, xem `RateLimitService`).
5. pgvector cần image `pgvector/pgvector:pg16` (đã dùng sẵn trong compose/k8s) — Postgres
   thường không có extension này.

## Cấu trúc thư mục

```
msvc/
├── ARCHITECTURE.md              # đọc trước tiên — toàn bộ quyết định thiết kế
├── docker-compose.microservices.yml
├── gateway/kong.yml             # cấu hình Kong (declarative, DB-less)
├── infra/postgres-init/         # script tạo 6 database logic
├── k8s/                         # manifest Kubernetes
├── services/
│   ├── identity-service/        # auth, user, customer-memories — JWT + refresh token + Redis
│   ├── catalog-service/         # product, category, topping, promotion
│   ├── order-service/           # order, table, reservation, dashboard (lớn nhất)
│   ├── inventory-service/       # ingredient, recipe, stock movement
│   ├── loyalty-service/         # điểm tích luỹ — nghe Kafka để cộng điểm bất đồng bộ
│   ├── payment-service/         # VNPay — không DB riêng, gọi order-service nội bộ
│   ├── ai-service/               # RAG thật — pgvector + embedding + Anthropic
│   └── realtime-service/        # WebSocket/STOMP — nghe Kafka, phát lại cho FE
└── frontend/                    # bản sao frontend gốc + 3 file plumbing (xem mục 10 ARCHITECTURE.md)
```
