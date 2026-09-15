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

## 4. Inventory Service (sau khi luồng đặt món đã chạy)

- Root Directory: `services/inventory-service`
- Dockerfile Path: `./Dockerfile`
- Environment variables (Secret): `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`
- Environment variable (Config): `DB_POOL_SIZE=3`
- Config: `IDENTITY_SERVICE_URL` là URL public của Identity Service, không thêm `/api`.

Sau đó thêm `INVENTORY_SERVICE_URL` vào Order Service và `VITE_INVENTORY_API_URL` vào Vercel.

> Không đưa mật khẩu Supabase hoặc `JWT_SECRET` vào GitHub. Chỉ tạo chúng dưới dạng
> **Secret** trên Render/Vercel.
