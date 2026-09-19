# Báo cáo lỗi kiểm tra trên web live (18/9) — đặt hàng thất bại & CORS realtime

Kiểm tra trực tiếp trên **https://nam-thang-coffee.vercel.app** (không phải đọc code suông —
đã bấm thử thêm món, đặt hàng thật, xem Console + Network của trình duyệt). Phát hiện 2 lỗi.
Lỗi #2 đã sửa sẵn code, đã lưu vào máy bạn (`D:\NamThangCoffee`, bạn nói đã push GitHub rồi).
Lỗi #1 KHÔNG phải bug code — cần build & deploy lại đúng cách trên Render.

Sau khi deploy xong theo hướng dẫn dưới, nhắn lại để mình vào kiểm tra lại web live.

---

## ✅ KẾT QUẢ KIỂM TRA LẠI (19/9, sau khi bạn redeploy)

**Lỗi #1 — ĐÃ HẾT HẲN.** Đặt thử 1 đơn thật trên web live (2 ly Cà phê sữa đá, Mang về,
Tiền mặt) → `POST /api/orders` trả **200 OK**, tạo đơn thành công:
```
{"id":12,"code":"NT-74864","status":"CONFIRMED","total":58000.00, ...}
```
Giao diện hiện đúng hóa đơn "Đơn #NT-74864", trạng thái "Đã xác nhận". Xác nhận
`catalog-service` + `order-service` đã cùng chạy bản mới, endpoint `/internal/products/batch`
hoạt động bình thường. Không cần làm gì thêm cho lỗi này.

**Lỗi #2 — CHƯA XONG, vẫn còn lỗi CORS lặp vô hạn trong Console.** Bundle JS mới đã lên
production (đổi hash, đúng code fix `REALTIME_BASE_URL`), nhưng Console vẫn thấy:
```
Access to XMLHttpRequest at 'https://nam-thang-coffee.onrender.com/ws/info?t=...' ...
blocked by CORS policy ... Access-Control-Allow-Credentials ... must be 'true'
```
Vẫn đang gọi nhầm sang **identity-service** (`nam-thang-coffee.onrender.com`) thay vì
realtime-service → nghĩa là biến môi trường `VITE_REALTIME_API_URL` **vẫn chưa được set trên
Vercel**, và/hoặc **realtime-service vẫn chưa được deploy trên Render**. Làm đúng 4 bước ở
mục "Việc bạn cần làm thêm" của Lỗi #2 bên dưới (deploy realtime-service → copy URL → thêm
`VITE_REALTIME_API_URL` trên Vercel → Redeploy Vercel) thì lỗi này mới hết.

Lưu ý phụ: có bắt được 1 lần lỗi CORS lẻ ở `GET /api/products?available=true` (catalog-service)
ngay lúc mới vào trang — gọi lại thủ công ngay sau đó thì lại 200 OK bình thường. Nhiều khả
năng chỉ là dính lúc Render "đánh thức" service (cold start) chứ không phải lỗi cấu hình CORS
thật; nếu bạn thấy hiện tượng vào trang lần đầu bị chậm/lỗi sản phẩm không tải được thì nhắn
lại, còn không thì không cần lo mục này.

---

## Lỗi #1 (NGHIÊM TRỌNG — chặn hoàn toàn việc đặt hàng)

**Hiện tượng:** Thêm món vào giỏ → bấm "Xác nhận đặt món" → luôn báo lỗi, không tạo được đơn.

**Bằng chứng bắt được (Network tab):**
```
POST https://namthang-order.onrender.com/api/orders
→ 400 Bad Request
{"message":"Catalog hiện không phản hồi. Vui lòng thử lại sau ít phút."}
```
Trong khi đó gọi thẳng `GET https://namthang-catalog.onrender.com/api/products` (và
`/categories`, `/toppings`) từ trình duyệt vẫn trả **200 OK** bình thường — tức
catalog-service đang sống và trả lời tốt cho các endpoint public.

**Nguyên nhân (đã đọc code, KHÔNG phải bug logic):**

`order-service` (file `CatalogClient.java`) gọi một endpoint **nội bộ mới**:
```java
// services/order-service/.../service/CatalogClient.java
client.get().uri("/internal/products/batch?ids={ids}", joined)...
```
Endpoint này (`GET /internal/products/batch`) là code **mới thêm gần đây** trong
`InternalCatalogController.java` (tối ưu: gộp nhiều lần gọi `/internal/products/{id}` lặp
lại thành 1 lần gọi duy nhất — xem comment trong `OrderService.appendItems`). Route này
**có trong code local**, nhưng rất có thể **catalog-service trên Render vẫn đang chạy bản
build cũ** (từ trước khi thêm endpoint này) → route không tồn tại → catalog-service trả về
lỗi (404/500 tuỳ Render) → `CatalogClient` gói MỌI lỗi HTTP (trừ 404 của `getProduct` đơn lẻ)
thành cùng 1 message chung "Catalog hiện không phản hồi" — nên thông báo này KHÔNG phản ánh
đúng lỗi gốc.

Vì `order-service` và `catalog-service` giờ chia sẻ chung 1 "hợp đồng" API nội bộ
(`/internal/products/batch`), **2 service này phải luôn cùng một phiên bản code** khi build
lại — thiếu 1 trong 2 là lỗi ngay như trên.

**Cách sửa (KHÔNG cần sửa code — chỉ cần deploy đúng):**

1. Trên Render Dashboard, vào **catalog-service** → **Manual Deploy** → **Deploy latest
   commit** (đảm bảo build từ đúng commit mới nhất bạn vừa push).
2. Làm tương tự với **order-service** (đảm bảo cũng đang chạy bản mới nhất).
3. Đợi cả 2 service chuyển sang trạng thái **Live** (xem tab Logs, dòng cuối thường có
   "Started ... Application in ... seconds").
4. Vào lại web, thêm món, đặt hàng thử lại.

**Nếu vẫn lỗi sau khi deploy lại cả 2:**
Mở Render → **catalog-service** → **Logs**, đặt hàng thử lại trên web, xem log xuất hiện
NGAY LÚC ĐÓ — sẽ có stack trace hoặc dòng lỗi thật (ví dụ `NumberFormatException`,
`DataAccessException`, hay đơn giản là log truy cập cho thấy request có tới đúng route hay
không). Gửi đoạn log đó lại nếu cần mình xem tiếp.

---

## Lỗi #2 (không chặn web, nhưng spam lỗi vô hạn trong Console) — ĐÃ SỬA CODE

**Hiện tượng:** Console trình duyệt liên tục (mỗi ~4-5 giây, vô hạn) báo:
```
Access to XMLHttpRequest at 'https://nam-thang-coffee.onrender.com/ws/info?t=...'
from origin 'https://nam-thang-coffee.vercel.app' has been blocked by CORS policy:
The value of the 'Access-Control-Allow-Credentials' header ... must be 'true' ...
```

**Nguyên nhân:** `frontend/src/lib/ws.js` tính địa chỉ WebSocket (SockJS/STOMP) bằng cách lấy
`BASE_URL` (biến `VITE_API_URL`, đang trỏ vào **identity-service** theo đúng hướng dẫn cũ
trong `RENDER_ORDER_SETUP.md`) rồi cắt `/api` và nối `/ws`. Nhưng identity-service:
- KHÔNG có endpoint SockJS `/ws` nào cả (endpoint đó thuộc `realtime-service`, một service
  RIÊNG BIỆT — xem `services/realtime-service/.../config/WsConfig.java`).
- Yêu cầu đăng nhập (401 "Yêu cầu đăng nhập") trên MỌI path không nằm trong danh sách
  permitAll, và có `allowCredentials(false)` trong CORS config.

→ Trình duyệt gửi request kèm cookie/credential tới 1 service không hỗ trợ, bị CORS chặn,
STOMP client tự động thử kết nối lại mỗi 4 giây, **vô hạn, mãi mãi**. Đồng thời, dò lại
`.env.example` thì thấy đúng là **chưa từng có biến `VITE_REALTIME_API_URL`** — realtime-
service có vẻ chưa từng được deploy/gán URL công khai.

**Code đã sửa (đã lưu vào máy bạn, bạn nói đã push GitHub):**

`frontend/src/lib/api.js` — thêm biến base URL riêng cho realtime:
```js
const REALTIME_BASE_URL = import.meta.env.VITE_REALTIME_API_URL || BASE_URL;
...
export { ApiError, BASE_URL, REALTIME_BASE_URL };
```

`frontend/src/lib/ws.js` — dùng biến mới thay vì `BASE_URL`:
```js
import { REALTIME_BASE_URL } from './api';
const WS_URL = REALTIME_BASE_URL.replace(/\/api\/?$/, '') + '/ws';
```

`frontend/.env.example` — ghi chú biến mới:
```
VITE_REALTIME_API_URL=http://localhost:8088/api
```

**Việc bạn cần làm thêm (phần hạ tầng, không phải code):**

1. Trên Render, tạo/deploy **Web Service** cho `services/realtime-service` (Root Directory:
   `services/realtime-service`, Dockerfile Path: `./Dockerfile`) — giống các service khác.
   Service này chủ yếu cần Kafka (nếu bạn đã có `KAFKA_BOOTSTRAP_SERVERS` chung thì dùng lại).
2. Sau khi realtime-service **Live**, copy URL public (vd
   `https://namthang-realtime.onrender.com`).
3. Trên **Vercel** → Project → Settings → Environment Variables, thêm:
   ```
   VITE_REALTIME_API_URL=https://namthang-realtime.onrender.com/api
   ```
4. **Redeploy lại trên Vercel** (bắt buộc — biến `VITE_*` được nhúng vào bundle lúc BUILD,
   đổi biến môi trường mà không redeploy thì web vẫn dùng bản build cũ).

---

## Cách tự kiểm tra sau khi deploy (không cần chờ mình)

1. Mở https://nam-thang-coffee.vercel.app, bấm F12 → tab **Console**: không còn thấy lỗi
   CORS lặp lại liên tục là lỗi #2 đã hết.
2. Mở tab **Network**, lọc `assets`, xem file `index-XXXXXXXX.js` — nếu tên file (phần hash
   sau "index-") **khác** với `index-B7amHuqi.js` (bản đang lỗi lúc mình kiểm tra) thì nghĩa
   là Vercel đã build bản mới.
3. Thêm 1 món vào giỏ → đặt hàng thử (chọn "Mang về", nhập SĐT, chọn "Tiền mặt") → nếu tạo
   đơn thành công (không còn báo "Catalog hiện không phản hồi") là lỗi #1 đã hết.

Xong các bước trên, nhắn lại để mình vào lại trang live xác nhận giúp bạn.
