# NamThangCoffee — Kiến trúc Microservices (đồ án tốt nghiệp)

> Tài liệu này mô tả việc tách hệ thống NamThangCoffee từ monolith (`backend/`) sang
> kiến trúc microservices thật sự, cộng thêm Kong (API gateway), Kafka (event bus),
> Redis (rate-limit/cache/refresh-token), Docker + Kubernetes (triển khai), và nâng cấp
> trợ lý AI thành RAG thật (embeddings + vector search). **`backend/` và `frontend/` gốc
> được giữ nguyên 100% làm fallback an toàn** — toàn bộ phần việc dưới đây nằm trong thư
> mục mới `services/` + `gateway/` + `k8s/`, cộng thêm 1 dòng cấu hình build-time duy
> nhất ở frontend (không sửa code/giao diện).

## 0. Nguyên tắc bắt buộc

1. **Không sửa UI/tính năng đã xong.** Frontend không đổi 1 dòng logic nào — chỉ đổi
   biến môi trường build (`VITE_API_URL`) để trỏ sang Kong thay vì trỏ thẳng backend
   monolith. Điều này khả thi vì `frontend/src/lib/api.js` và `lib/ws.js` đã đọc base
   URL từ `import.meta.env.VITE_API_URL` sẵn từ trước — không cần đổi code.
2. **Giữ nguyên contract API** (path, method, request/response JSON) của từng service
   giống hệt monolith cũ, để frontend hoạt động không cần biết gì đã đổi ở backend.
3. **An toàn trước, đồng bộ khi cần.** Những nghiệp vụ vốn dĩ phải chặn đồng bộ trong
   bản gốc (vd: kiểm tra đủ nguyên liệu trước khi chuyển trạng thái PREPARING) vẫn gọi
   REST đồng bộ giữa các service. Những việc vốn dĩ "làm sau cũng được" (tích điểm sau
   khi đơn COMPLETED, đẩy realtime cho người xem) chuyển sang Kafka bất đồng bộ — vừa
   đúng bản chất distributed system, vừa không đổi trải nghiệm người dùng.
4. **Không thể build/chạy thử trong sandbox này** (Docker Hub + Maven Central bị chặn
   ở môi trường cloud này). Toàn bộ code được viết cẩn thận, bám sát 1:1 logic gốc đã
   đọc đầy đủ từ `backend/`, nhưng **bắt buộc phải build thử trên máy của bạn**
   (`mvn -q -DskipTests package` từng service, hoặc `docker compose build`) trước khi
   dùng cho báo cáo/demo. Xem mục 9 "Rủi ro & việc cần tự kiểm tra".

## 1. Danh sách service

| Service | Port | DB (Postgres logical DB) | Vai trò |
|---|---|---|---|
| identity-service | 8081 | identity_db | Đăng ký/đăng nhập, JWT access+refresh, chống brute-force, quản lý nhân sự/khách hàng, kỷ niệm khách hàng (customer memories) |
| catalog-service | 8082 | catalog_db | Sản phẩm, size, topping, danh mục, khuyến mãi |
| order-service | 8083 | order_db | Đơn hàng, bàn, đặt bàn, dashboard, điều phối nghiệp vụ trung tâm |
| inventory-service | 8084 | inventory_db | Nguyên liệu, công thức (BOM), tồn kho, lịch sử nhập kho |
| loyalty-service | 8085 | loyalty_db | Điểm tích luỹ (số dư, lịch sử, đổi điểm) |
| payment-service | 8086 | *(không DB)* | Tích hợp cổng VNPay (tạo link, xác minh chữ ký, IPN) |
| ai-service | 8087 | ai_db (+pgvector) | Trợ lý AI dạng RAG thật + gợi ý món |
| realtime-service | 8088 | *(không DB)* | Tiêu thụ Kafka, phát realtime qua WebSocket/STOMP (`/ws`) |
| gateway (Kong) | 8000 (proxy), 8001 (admin) | *(không DB, dùng DB-less declarative config)* | Cổng vào duy nhất cho frontend |

Tổng cộng 8 service nghiệp vụ + 1 API gateway = kiến trúc phân tán thật, mỗi service
1 database riêng (database-per-service), độc lập build/deploy/scale.

## 2. Vì sao chia ranh giới như vậy

- **identity-service** ôm cả `CustomerMemory` vì đây là nội dung do User tạo và cần
  kiểm tra quyền sở hữu dựa trên `User` — giữ trong cùng service để tránh gọi chéo chỉ
  để check "memory.author.id == principal.id()".
- **order-service** là service trung tâm — ôm `CafeOrder`, `OrderItem`, `DiningTable`,
  `TableReservation`, **và `Payment`** (dù có vẻ "payment" nên tách riêng, nhưng
  `OrderService.pay()`/`markPaidByGateway()` bản gốc sửa `Payment` và `CafeOrder` trong
  *cùng 1 transaction*a — tách ra sẽ tạo distributed transaction rất dễ vỡ dữ liệu cho
  một đồ án. Thay vào đó, **payment-service chỉ đóng vai trò "cổng thanh toán VNPay"**
  (tạo URL, xác minh chữ ký HMAC, nhận IPN) — không giữ dữ liệu, gọi REST nội bộ sang
  order-service để cập nhật trạng thái đơn. Đây vẫn là ranh giới microservice hợp lệ:
  "VNPay protocol adapter" tách khỏi "order state owner".
- **loyalty-service** giữ số dư điểm (`loyalty_balances`) **độc lập khỏi `User`** —
  bản gốc lưu `loyaltyPoints` ngay trên entity `User`, nhưng khi `User` thuộc về
  identity-service thì "điểm tích luỹ" là nghiệp vụ của loyalty-service, không phải
  identity. identity-service khi trả `AuthResponse` sẽ gọi nội bộ sang loyalty-service
  để lấy điểm hiện tại, giữ nguyên contract JSON cũ (thêm 1 lần gọi REST nội bộ, chấp
  nhận được vì login không cần tốc độ cực cao).
- **inventory-service**: việc trừ kho khi chuyển đơn sang PREPARING **bắt buộc đồng bộ**
  (bản gốc chặn luôn nếu thiếu nguyên liệu) — order-service gọi REST đồng bộ
  `POST /internal/inventory/ensure-and-deduct`, không dùng Kafka ở bước này vì nghiệp vụ
  cần biết kết quả ngay để quyết định có cho chuyển trạng thái hay không.
- **realtime-service**: thay cho `OrderEventPublisher` (gọi trực tiếp trong process).
  Giờ order-service chỉ **publish sự kiện lên Kafka**, không biết ai đang lắng nghe —
  đúng tinh thần loose coupling. realtime-service subscribe rồi bắn tiếp qua STOMP,
  giữ nguyên 3 topic cũ (`/topic/orders`, `/topic/kitchen`, `/topic/tables`) nên frontend
  (`lib/ws.js`, không đổi gì) hoạt động y hệt.
- **ai-service**: RAG thật cần dữ liệu sản phẩm real-time — thay vì gọi trực tiếp
  `ProductRepository` (không còn trong service này), ai-service đồng bộ định kỳ (mỗi 5
  phút, `@Scheduled`) qua REST catalog-service để build lại vector index.

## 3. Giao tiếp giữa các service

### 3.1 Đồng bộ (REST nội bộ, prefix `/internal/**`, KHÔNG qua Kong, gọi thẳng qua Docker network)

| Gọi từ → đến | Endpoint | Mục đích |
|---|---|---|
| order-service → catalog-service | `GET /internal/products/{id}`, `GET /internal/products/{id}/sizes`, `GET /internal/toppings` | Lấy giá/tình trạng món khi tạo đơn/gọi thêm món |
| order-service → catalog-service | `POST /internal/promotions/validate`, `POST /internal/promotions/{id}/mark-used` | Áp mã khuyến mãi |
| order-service → inventory-service | `POST /internal/inventory/ensure-and-deduct` | Kiểm tra + trừ kho khi vào PREPARING (đồng bộ, chặn nếu thiếu) |
| order-service → inventory-service | `GET /internal/inventory/low-stock-count` | Cho dashboard |
| order-service → loyalty-service | `GET /internal/loyalty/{userId}/balance`, `POST /internal/loyalty/{userId}/redeem` | Đổi điểm lúc checkout (đồng bộ, cần biết ngay đủ/thiếu điểm) |
| order-service → identity-service | `GET /internal/users/{id}`, `GET /internal/users/count?role=CUSTOMER` | Thông tin khách hàng cho đơn, số liệu dashboard |
| identity-service → loyalty-service | `GET /internal/loyalty/{userId}/balance` | Trả field `loyaltyPoints` trong `AuthResponse` giống hệt bản gốc |
| payment-service → order-service | `GET /internal/orders/{id}`, `POST /internal/orders/by-code/{code}/mark-paid-gateway` | VNPay tạo link cần total/code; IPN xác nhận thì cập nhật đơn |
| ai-service → catalog-service | `GET /internal/products` | Đồng bộ định kỳ để build vector index |
| ai-service → order-service | `GET /internal/dashboard?days=7` | Nhận xét quản lý (managerInsight) |

Các endpoint `/internal/**` **không đi qua Kong**, không yêu cầu JWT khách hàng (vì đây
là service-to-service trong mạng nội bộ Docker/K8s — không lộ ra ngoài internet). Trong
Kubernetes, có thể siết thêm bằng NetworkPolicy chỉ cho phép pod trong namespace gọi
nhau (đã ghi chú trong `k8s/`).

### 3.2 Bất đồng bộ (Kafka)

| Topic | Publisher | Subscriber(s) | Payload |
|---|---|---|---|
| `namthang.order-events` | order-service (mọi lần đơn được tạo/đổi trạng thái) | realtime-service (luôn), loyalty-service (chỉ khi `eventType=COMPLETED`) | `{eventType, order: <CafeOrder JSON>}` |
| `namthang.table-events` | order-service (mọi lần bàn đổi trạng thái) | realtime-service | `<DiningTable JSON>` |

realtime-service nhận `namthang.order-events` rồi bắn lại STOMP tới **cả** `/topic/orders`
**và** `/topic/kitchen` (giống hệt `OrderEventPublisher.orderChanged` bản gốc gọi 2 lần).

## 4. Bảo mật (theo đúng yêu cầu: chống brute-force, refresh token, secrets)

### 4.1 JWT 2 lớp (access + refresh)
- **Access token**: JWT HMAC-SHA256 như cũ, nhưng hạ thời hạn xuống **15 phút**
  (`app.jwt.access-expiration-ms=900000`) thay vì 1 ngày — giảm thiệt hại nếu token bị
  lộ.
- **Refresh token**: chuỗi ngẫu nhiên 256-bit (`SecureRandom`), lưu trong **Redis** với
  key `refresh:<token>` → `userId`, TTL 7 ngày. **Rotation**: mỗi lần gọi
  `POST /api/auth/refresh`, token cũ bị xoá ngay và cấp token mới — nếu 1 refresh token
  bị đánh cắp và dùng, lần hợp lệ tiếp theo của chủ sở hữu thật sẽ thất bại (token đã bị
  rotate) → phát hiện được refresh token bị đánh cắp.
- **Thu hồi (revocation)**: `POST /api/auth/logout` xoá refresh token khỏi Redis ngay.
  Vì access token vẫn là JWT stateless (không tra DB mỗi request để giữ hiệu năng), nó
  **không** thể bị thu hồi giữa chừng — đây là đánh đổi hợp lý vì access token chỉ sống
  15 phút. Đây là điểm có thể nêu trong báo cáo là hướng cải tiến (danh sách đen JWT
  trong Redis nếu cần thu hồi tức thời).
- Mỗi service (trừ realtime-service — không cần biết ai đang gọi) có 1 bản sao nhỏ của
  `JwtService`/`JwtAuthFilter`/`CurrentUser`/`SecurityConfig`, dùng chung
  `JWT_SECRET` qua biến môi trường — validate access token độc lập, không gọi
  identity-service mỗi request (đúng nguyên tắc "mỗi service tự chủ", tránh
  identity-service trở thành single point of failure cho toàn hệ thống).

### 4.2 Chống brute-force / rate limiting (Redis)
- **Đăng nhập sai liên tiếp**: identity-service đếm số lần sai theo key
  `login-fail:<email>` (Redis `INCR` + `EXPIRE 900s`). Quá **5 lần sai trong 15 phút**
  → khoá thêm đăng nhập với email đó trong 15 phút, trả `429 Too Many Requests` kèm
  thông báo tiếng Việt rõ ràng, **không tiết lộ** email có tồn tại hay không (giữ
  nguyên thông điệp "Email hoặc mật khẩu không đúng" như bản gốc để không lộ thông tin
  tài khoản).
- **Rate limit theo IP ở tầng gateway**: Kong bật plugin `rate-limiting` (Redis-backed,
  policy `redis`) cho toàn bộ route — mặc định 300 request/phút/IP cho API thường, và
  route `/api/auth/login`, `/api/auth/register` bị siết riêng còn **20 request/phút/IP**
  để chặn brute-force/spam tạo tài khoản ngay ở gateway trước khi vào tới service.
- Các endpoint public khác (đặt món khách vãng lai, tra cứu đơn theo mã...) vẫn đi qua
  rate-limit chung của Kong để chống lạm dụng (DoS) mà không cần đăng nhập.

### 4.3 Secrets — không hardcode
- Không service nào hardcode secret trong code hay `application.yml` — tất cả đọc qua
  biến môi trường với giá trị mặc định **chỉ dùng cho dev** (giống style bản gốc):
  `JWT_SECRET`, `DB_PASSWORD` (riêng theo từng DB user), `ANTHROPIC_API_KEY`,
  `VOYAGE_API_KEY`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`.
- `docker-compose.microservices.yml` đọc từ file `.env` (đã có `.gitignore` từ trước,
  xem `.env.example` gốc) — thêm các biến mới vào `.env.example`.
- Trong Kubernetes: toàn bộ secret nằm trong `k8s/secrets.yaml` dạng `Secret` (base64,
  **chỉ là ví dụ/placeholder**, bạn phải tự thay bằng giá trị thật khi deploy thật, hoặc
  dùng `kubectl create secret` / Sealed Secrets / Vault ở môi trường thật) — không commit
  secret thật vào git.

## 5. RAG thật cho trợ lý AI (ai-service)

Bản gốc "RAG" chỉ là nhét *toàn bộ* menu vào system prompt (prompt-stuffing) — với menu
nhỏ thì ổn, nhưng không phải RAG thật và không scale. Bản mới:

1. **Nguồn tri thức**: sản phẩm (đồng bộ định kỳ từ catalog-service) + một tập nhỏ đoạn
   văn bản tĩnh (giờ mở cửa, wifi, chính sách) — mỗi món/đoạn là 1 "document".
2. **Embedding**: gọi Voyage AI (`voyage-3-lite`, đối tác embedding được Anthropic
   khuyến nghị) nếu có `VOYAGE_API_KEY`; **nếu không cấu hình**, dùng embedding cục bộ
   xác định (deterministic hashing n-gram → vector 256 chiều) để RAG vẫn chạy được khi
   demo mà không cần trả phí — giữ đúng tinh thần "chưa điền key vẫn chạy bình thường"
   của bản gốc.
3. **Lưu trữ vector**: Postgres + extension `pgvector` (`ai_db`), bảng
   `knowledge_chunks(id, content, source_type, source_id, embedding vector(256))`.
4. **Truy hồi (retrieval)**: khi có câu hỏi, embed câu hỏi rồi
   `ORDER BY embedding <=> :queryVector LIMIT 5` (cosine distance qua pgvector) lấy top-5
   đoạn liên quan nhất — đây là bước RAG thật, không còn nhét hết menu.
5. **Sinh câu trả lời**: ghép top-5 đoạn vào system prompt (ngắn hơn nhiều, luôn liên
   quan) rồi gọi `AnthropicClient` y hệt bản gốc; nếu chưa cấu hình `ANTHROPIC_API_KEY`
   thì rơi xuống bộ trả lời rule-based cũ (`recommend()`/các câu hỏi cố định) — **hành vi
   fallback giữ nguyên 100%** để không phá tính năng đang chạy tốt.
6. Endpoint `/api/ai/chat`, `/api/ai/recommendation`, `/api/ai/insight` giữ nguyên path +
   contract JSON như bản gốc.

## 6. Kong Gateway

`gateway/kong.yml` (declarative, DB-less) định tuyến theo path prefix về đúng service,
strip prefix trước khi forward (mỗi service vẫn expose y hệt `/api/...` như bản gốc để
code Java không cần đổi path):

```
/api/auth/**, /api/users/**, /api/customer-memories/**        -> identity-service:8081
/api/products/**, /api/categories/**, /api/toppings/**,
/api/promotions/**                                             -> catalog-service:8082
/api/orders/**, /api/tables/**, /api/reservations/**,
/api/dashboard/**                                               -> order-service:8083
/api/inventory/**                                                -> inventory-service:8084
/api/loyalty/**                                                  -> loyalty-service:8085
/api/payments/**                                                 -> payment-service:8086
/api/ai/**                                                       -> ai-service:8087
/ws/**                                                           -> realtime-service:8088 (WebSocket upgrade)
```

Kong plugin bật ở mức global: `cors` (giữ `allowedOriginPatterns` mở như bản gốc vì FE
public), `rate-limiting` (Redis policy, xem 4.2), `request-transformer` không cần vì mỗi
service tự nhận `/api/...` path đầy đủ (Kong route dùng `strip_path: false`).

## 7. Hạ tầng dữ liệu

- **PostgreSQL 16** — 1 container, 6 database logic (`identity_db`, `catalog_db`,
  `order_db`, `inventory_db`, `loyalty_db`, `ai_db`) tạo tự động qua script init
  `infra/postgres-init/init-databases.sh`. Mỗi service chỉ có quyền/kết nối tới đúng 1
  DB của mình (`DB_URL` riêng từng service).
- **Redis 7** — 1 container dùng chung cho: refresh-token store (identity-service),
  rate-limit counters (identity-service + Kong), cache embedding tạm (ai-service).
  Dùng chung instance nhưng khác key-prefix/DB index (`SELECT 0/1/2`) để tách biệt.
- **Kafka (KRaft mode, không cần Zookeeper)** — 1 broker `apache/kafka` image, đủ cho
  quy mô đồ án; topic tự tạo (`auto.create.topics.enable=true`) hoặc khởi tạo tường minh
  qua `infra/kafka-init/`.

## 8. Triển khai

- **Docker Compose** (`docker-compose.microservices.yml`, ở root, **song song** với
  `docker-compose.yml` gốc — không đụng file cũ): dựng toàn bộ 8 service + Postgres +
  Redis + Kafka + Kong + frontend (build với `VITE_API_URL=http://localhost:8000/api`)
  bằng 1 lệnh `docker compose -f docker-compose.microservices.yml up --build`.
- **Kubernetes** (`k8s/`): mỗi service 1 `Deployment` + `Service` (ClusterIP), Postgres/
  Redis/Kafka dùng `StatefulSet` đơn giản (đủ cho demo, không phải production HA),
  `Secret`/`ConfigMap` cho từng service, Kong triển khai bằng
  `Deployment` + `Service` type `LoadBalancer` (hoặc `NodePort` nếu chạy local
  minikube/kind) làm entrypoint duy nhất, `Ingress` tuỳ chọn nếu cluster có ingress
  controller.

## 9. Rủi ro & việc cần tự kiểm tra trên máy bạn

Môi trường sandbox này **không có mạng ra Docker Hub / Maven Central** nên **không build
thử/compile thử được** — toàn bộ code dưới đây được viết thủ công, bám sát rất sát logic
gốc đã đọc đầy đủ, nhưng bạn **bắt buộc** phải:

1. `cd services/<tên-service> && mvn -q -DskipTests compile` từng service để bắt lỗi cú
   pháp/import trước.
2. Đặc biệt kiểm tra kỹ 2 file sau — bản gốc bị lỗi giới hạn độ sâu thư mục khi đồng bộ
   sang máy tôi nên **tôi phải suy luận lại nội dung từ cách chúng được gọi ở nơi khác**,
   không đọc được nguyên văn:
   - `OrderRepository` (suy luận: `JpaRepository<CafeOrder, Long>` +
     `findByCustomerOrderByCreatedAtDesc(User)`)
   - `LoyaltyTransactionRepository` (suy luận: `JpaRepository<LoyaltyTransaction, Long>`
     + `findByUserOrderByCreatedAtDesc(User)`)
   - `PromotionService` (suy luận toàn bộ từ cách `OrderService`/`PromotionController`
     gọi `validate()`/`discountFor()`/`markUsed()`) — logic mới viết lại trong
     `catalog-service` cần bạn đối chiếu lại với hành vi thật đang chạy (giảm giá %,
     giảm giá tiền mặt, kiểm tra hết hạn/hết lượt/đơn tối thiểu).
3. `docker compose -f docker-compose.microservices.yml up --build` rồi test end-to-end:
   đăng ký → đăng nhập → đặt món → chuyển trạng thái đơn (kiểm tra trừ kho) → thanh toán
   → xem điểm tích luỹ cộng đúng → hỏi trợ lý AI.
4. pgvector extension cần image Postgres có sẵn extension này
   (`pgvector/pgvector:pg16`, đã dùng trong compose) — nếu bạn đổi sang Postgres thường
   thì phải tự cài extension hoặc bỏ tính năng vector search.

## 10. Việc KHÔNG làm trong lần này

- Không xoá/sửa `backend/`, `frontend/` gốc trong thư mục `NamThangCoffee/` của bạn —
  giữ nguyên 100% làm bản chạy dự phòng. Toàn bộ microservices + frontend đã build sẵn
  nằm trong `msvc/` (thư mục **mới**, song song, không đụng vào `NamThangCoffee/`).
- `msvc/frontend/` là **bản sao** của `frontend/` gốc, KHÔNG đổi bất kỳ file `.jsx`/`.css`
  nào có markup/giao diện. Chỉ 3 file bị đổi, cả 3 đều thuần logic gọi mạng, không đụng
  1 dòng JSX/CSS/UI nào:
  - `src/lib/api.js`: thêm `getRefreshToken()`/`setRefreshToken()` + cơ chế tự làm mới
    access token khi gặp lỗi 401 (gọi `/auth/refresh`, thử lại request 1 lần) — hàm
    `api.get/post/patch/del` dùng ở khắp nơi trong code gốc giữ nguyên chữ ký, hành vi
    thành công không đổi.
  - `src/context/AuthContext.jsx`: `applySession()` lưu thêm `refreshToken` (field mới,
    additive, trong `AuthResponse`); `logout()` gọi thêm `/auth/logout` để thu hồi refresh
    token phía server (best-effort, không chặn UI) — chữ ký hàm `login/register/logout`
    không đổi, không component nào gọi các hàm này cần sửa.
  - `.env.example`: đổi `VITE_API_URL` sang cổng Kong (8000) thay vì cổng backend cũ
    (8080) — biến môi trường build, không phải code.
- Không triển khai service mesh (Istio/Linkerd) — ngoài phạm vi đồ án, Kong + Kafka +
  Redis + K8s đã đủ thể hiện kiến trúc phân tán.
