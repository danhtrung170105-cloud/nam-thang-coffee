# Khắc phục tốc độ khi triển khai lên Render free tier

Ghi lại những gì đã kiểm tra và sửa trong dự án, để đối chiếu khi viết báo cáo.

## 1. Lỗi nghiêm trọng đã sửa: 4 service không đọc đúng cổng của Render

Render cấp cổng lắng nghe qua biến môi trường `PORT` (giá trị này Render tự sinh, không
cố định) — app **bắt buộc** phải bind vào cổng đó thì Render mới forward được traffic tới
container. Kiểm tra `application.yml` của cả 8 service thì thấy 4 service dùng cổng viết
chết, không đọc `PORT`:

- `ai-service` — `server.port: 8087`
- `loyalty-service` — `server.port: 8085`
- `payment-service` — `server.port: 8086`
- `realtime-service` — `server.port: 8088`

(`identity-service`, `catalog-service`, `order-service`, `inventory-service` đã đúng —
dùng `${PORT:...}`.)

Hậu quả nếu triển khai 4 service này lên Render mà không sửa: Render health-check không
bao giờ thấy service "Live", request bị treo tới khi timeout — đây rất có thể là một phần
nguyên nhân "đặt hàng chậm" nếu luồng thanh toán đi qua `payment-service`. Đã sửa cả 4 file
thành `server.port: ${PORT:<cổng cũ>}`, giữ nguyên cổng cũ làm mặc định khi chạy Docker
Compose local (không có biến `PORT`).

**Việc bạn cần làm:** build lại và deploy lại 4 service này lên Render sau khi pull thay
đổi này.

## 2. Tối ưu JVM cho free tier (512MB RAM, CPU chia sẻ)

Thêm vào `ENTRYPOINT` của cả 8 `Dockerfile`:

```
java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:MaxRAMPercentage=50.0 -Xss256k -jar app.jar
```

- `UseSerialGC`: GC đơn giản, ít overhead hơn G1 (mặc định) khi heap nhỏ và chỉ có 1 CPU.
- `TieredStopAtLevel=1`: tắt tầng compile C2 (JIT nặng) — khởi động nhanh hơn, tốn ít CPU
  hơn trong vài chục giây đầu, đánh đổi bằng throughput đỉnh thấp hơn một chút (không đáng
  kể với traffic thấp của đồ án).
- `MaxRAMPercentage=50.0`: giới hạn heap ở 50% RAM container thay vì mặc định 25% (JVM tự
  đọc cgroup limit của container để tính) — tránh Spring Boot (JPA + Security + Redis)
  khởi động bị chậm/OOM do heap quá nhỏ, đồng thời chừa đủ chỗ cho Metaspace/thread/native
  memory trong ngân sách 512MB.
- `Xss256k`: giảm stack size mỗi thread từ 1MB mặc định xuống 256KB — với ứng dụng
  REST/JPA thông thường vẫn đủ, tiết kiệm RAM khi có nhiều thread.

Không cần sửa gì thêm ở code hay `pom.xml`; đây là thay đổi thuần vận hành.

## 3. Giữ service "ấm" mà không dùng hết quota 750h/tháng

Đã thêm `.github/workflows/keep-alive.yml`. Cách bật:

1. Trên GitHub, vào repo → **Settings → Secrets and variables → Actions → Variables** →
   **New repository variable**.
2. Tên biến: `KEEPALIVE_URLS`. Giá trị: URL public của các service muốn giữ ấm, dạng
   `.../actuator/health`, cách nhau bằng dấu phẩy. Ví dụ:
   ```
   https://namthang-identity.onrender.com/actuator/health,https://namthang-order.onrender.com/actuator/health
   ```
3. Workflow tự chạy mỗi 10 phút, **trong khung 07:00–22:50 giờ Việt Nam** (00:00–15:50
   UTC) để đỡ tốn quota. Có thể bấm chạy tay qua tab **Actions → keep-alive-render → Run
   workflow** trước buổi demo để chắc chắn mọi service đã "nóng".

**Lưu ý quota (quan trọng):** 750 giờ instance/tháng dùng chung cho toàn workspace Render,
không phải mỗi service 750 giờ riêng. Một service chạy suốt khung 16 giờ/ngày cả tháng đã
tốn khoảng 480 giờ; hai service đã là khoảng 960 giờ, vượt quota trước khi tính traffic
thực tế. Vì vậy chỉ đưa **một** service quan trọng nhất vào `KEEPALIVE_URLS` (ưu tiên
`order-service`). Muốn phản hồi ổn định ở nhiều service, hãy dùng gói luôn chạy.

## 4. Việc cần tự kiểm tra thêm (chưa sửa được từ xa)

- `identity-service` cần Redis (refresh token + rate-limit). Nếu khi deploy lên Render bạn
  chưa trỏ `REDIS_HOST`/`REDIS_PORT` tới một Redis free có thể truy cập từ Internet (ví dụ
  Upstash — có gói free, không hết hạn theo ngày như Postgres free của Render), phần
  refresh-token/rate-limit sẽ lỗi hoặc luôn dùng giá trị mặc định `localhost` (sai khi chạy
  trên Render). Kiểm tra lại biến môi trường đã set trên Render dashboard cho
  `identity-service`.
- Sau khi build lại 4 service ở mục 1, nhớ kiểm tra lại đúng luồng RENDER_ORDER_SETUP.md
  mục 4 (Inventory) một lần nữa nếu inventory-service cũng từng bị lỗi tương tự trước khi
  bạn deploy nó.
- Chưa build/compile thử được 8 service trong phiên này (không có Maven/mạng ra Maven
  Central ở đây) — bạn vẫn cần tự `mvn -q -DskipTests package` từng service trước khi
  build Docker image để chắc chắn code biên dịch được sau khi merge các thay đổi này.
