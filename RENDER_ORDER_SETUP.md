# Triển khai luồng đặt món trên Render

Hiện `identity-service` đã chạy. Để khách đặt món thật, triển khai theo thứ tự dưới đây.
Mỗi service là một **Web Service** kiểu Docker, dùng cùng repository GitHub và nhánh `main`.

## 1. Catalog Service

- Root Directory: `services/catalog-service`
- Dockerfile Path: `./Dockerfile`
- Environment variables (Secret): `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`
- Environment variable (Config): `DB_POOL_SIZE=3`
- Dùng đúng ba biến database và `JWT_SECRET` đang dùng cho Identity Service.

Sau khi trạng thái service là **Live**, sao chép URL public, ví dụ
`https://namthang-catalog.onrender.com`.

## 2. Order Service

- Root Directory: `services/order-service`
- Dockerfile Path: `./Dockerfile`
- Environment variables (Secret): `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`
- Environment variable (Config): `DB_POOL_SIZE=3`
- Environment variables (Config):
  - `CATALOG_SERVICE_URL`: URL public của Catalog Service, không thêm `/api`
  - `IDENTITY_SERVICE_URL`: URL public của Identity Service, không thêm `/api`

`INVENTORY_SERVICE_URL` và `LOYALTY_SERVICE_URL` có thể thêm sau. Chúng không chặn
việc tạo đơn cơ bản; Inventory Service cần cho luồng trừ kho khi nhân viên chuyển đơn sang pha chế.

## 3. Vercel

Trong **Project → Settings → Environment Variables**, thêm cho môi trường Production:

```text
VITE_IDENTITY_API_URL=https://<identity-service>.onrender.com/api
VITE_CATALOG_API_URL=https://<catalog-service>.onrender.com/api
VITE_ORDER_API_URL=https://<order-service>.onrender.com/api
VITE_INVENTORY_API_URL=https://<inventory-service>.onrender.com/api
VITE_LOYALTY_API_URL=https://<loyalty-service>.onrender.com/api
VITE_PAYMENT_API_URL=https://<payment-service>.onrender.com/api
VITE_AI_API_URL=https://<ai-service>.onrender.com/api
```

Giữ hoặc đặt `VITE_API_URL` bằng `VITE_IDENTITY_API_URL` để tương thích các endpoint
chưa tách service. `VITE_LOYALTY_API_URL` và `VITE_AI_API_URL` là bắt buộc nếu bật
tích điểm hoặc trợ lý AI; nếu thiếu, frontend sẽ gửi nhầm request về Identity Service.
Sau khi lưu, chọn **Redeploy** deployment mới nhất trên Vercel.

**BẮT BUỘC thêm (mục đã bỏ sót trước đây — gây lỗi CORS lặp vô hạn):**
```text
VITE_REALTIME_API_URL=https://<realtime-service>.onrender.com/api
```
Trước đây `lib/ws.js` không có biến riêng nên lùi về `VITE_API_URL` (Identity Service) để
suy ra địa chỉ WebSocket — Identity Service không có endpoint `/ws` và yêu cầu đăng nhập
trên mọi path, nên trình duyệt bị CORS chặn (thiếu `Access-Control-Allow-Credentials`) và
STOMP client tự động thử kết nối lại mỗi ~4s, vô hạn. Đã sửa code (`lib/api.js`, `lib/ws.js`)
để dùng đúng biến này; NHỚ deploy `services/realtime-service` lên Render (Root Directory
`services/realtime-service`, cấu hình DB/JWT_SECRET như các service khác — service này
không có bảng riêng nên không cần DB nếu chỉ dùng Kafka+WebSocket) rồi mới set biến trên.

## 4. Inventory Service (sau khi luồng đặt món đã chạy)

- Root Directory: `services/inventory-service`
- Dockerfile Path: `./Dockerfile`
- Environment variables (Secret): `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`
- Environment variable (Config): `DB_POOL_SIZE=3`
- Config: `IDENTITY_SERVICE_URL` là URL public của Identity Service, không thêm `/api`.

Sau đó thêm `INVENTORY_SERVICE_URL` vào Order Service và `VITE_INVENTORY_API_URL` vào Vercel.

## 5. Đặt hàng báo lỗi "Catalog hiện không phản hồi" (400) dù Catalog Service đang Live

Kiểm tra trực tiếp trên web live ngày 18/9 thấy `POST /api/orders` luôn trả 400 với đúng
message này, dù gọi thẳng `GET /api/products`, `/api/categories`, `/api/toppings` từ trình
duyệt tới Catalog Service vẫn 200 bình thường. Nguyên nhân: `CatalogClient.getProducts()`
trong Order Service gọi endpoint **mới** `GET /internal/products/batch?ids=...` (thêm gần
đây để gộp N lần gọi `/internal/products/{id}` thành 1 — xem OrderService.appendItems) —
route này chỉ tồn tại trong code catalog-service **local**, rất có thể Catalog Service trên
Render vẫn đang chạy bản build cũ chưa có endpoint này (404 phía Catalog Service bị
`CatalogClient` gói lại thành message chung "Catalog hiện không phản hồi").

**Việc cần làm:** build & deploy lại (redeploy) CẢ `catalog-service` LẪN `order-service`
lên Render với code mới nhất trong repo (2 service này phải cùng phiên bản vì chia sẻ hợp
đồng API nội bộ `/internal/products/batch`), rồi thử đặt lại 1 đơn để xác nhận. Nếu vẫn
lỗi sau khi redeploy cả hai, mở Render → catalog-service → Logs ngay sau lần đặt hàng thất
bại để xem status/exception thật (có thể là NumberFormatException nếu `ids` rỗng, hoặc lỗi
DB) thay vì đoán tiếp.

> Không đưa mật khẩu Supabase hoặc `JWT_SECRET` vào GitHub. Chỉ tạo chúng dưới dạng
> **Secret** trên Render/Vercel.
