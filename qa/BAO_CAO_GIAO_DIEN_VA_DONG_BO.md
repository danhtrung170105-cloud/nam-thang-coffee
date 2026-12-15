# Kiểm thử giao diện và đồng bộ — 12/12/2026

Môi trường: Docker Compose `nam-thang-coffee-main`, React/Vite, các service Spring Boot và dữ liệu demo local. Địa chỉ máy trong phiên kiểm tra: `192.168.1.173:5180`.

## Thay đổi

- QR dùng IP/tên miền đang truy cập thay vì ưu tiên địa chỉ cũ được nhúng lúc build. Khi mở qua localhost, quản lý có thể nhập và lưu địa chỉ QR. Đổi địa chỉ sẽ tạo lại toàn bộ ảnh QR, bỏ kết quả sinh ảnh của phiên cũ. Có liên kết Mở bàn để kiểm tra bằng máy tính.
- Đã bỏ đoạn thông báo “Mã QR dẫn tới: ... Khi dùng địa chỉ mạng nội bộ ...” theo yêu cầu.
- Header điện thoại: logo co theo cột, các nút menu/tài khoản/giỏ hàng có vùng bấm riêng. Laptop dùng menu thu gọn để tránh ô tìm kiếm chồng lên điều hướng.
- Menu: bỏ khoảng trống 70px bên phải trên điện thoại, thẻ món tận dụng chiều rộng. Tiện ích AI/liên hệ/nhạc chuyển xuống thanh ngang đáy và có chừa khoảng trống cuối trang.
- Biểu mẫu điện thoại dùng chữ nhập 16px; modal giới hạn theo chiều cao khung nhìn và cuộn bên trong. Bổ sung tên nút và vai trò dialog cho hộp chọn món.
- Sửa tràn thanh nhân viên, danh sách khuyến mãi, các cột quản lý thực đơn và giỏ hàng/thanh toán có dữ liệu.
- Trang thanh toán hiển thị cả topping, đường/đá, số lượng và tổng tiền. Gắn đúng lớp checkout-page để các quy tắc giao diện có hiệu lực.
- Docker local dùng WebSocket cùng origin; đăng ký lại STOMP khi kết nối lại. Backend phát sự kiện cả khi tạo và xóa bàn.
- Dashboard dùng ngày Việt Nam, bỏ cập nhật kết quả truy vấn đã hết hiệu lực; khi dữ liệu vận hành chưa tải được, không biến lỗi mạng thành số 0 giả.

## Kết quả

1. Frontend build thành công; order-service chạy Maven verify thành công.
2. API hồi quy: **97/97 đạt**, kết quả chi tiết trong `fix-regression-results.json`. Đã chạy lại sau sửa backend.
3. Unit test order-service: **10/10 đạt**, không lỗi hoặc bỏ qua. Có hai ca mới kiểm tra sự kiện tạo/xóa bàn; xem `order-unit-results.txt`.
4. Rà giao diện bằng trình duyệt ở 320, 375, 768 và 1366px. Các nhóm trang được rà gồm trang chủ, menu, giỏ, thanh toán có món, đặt bàn, tài khoản, lịch sử đơn, điểm thành viên; các trang giới thiệu/khuyến mãi/chính sách/xác thực; tổng quan, thực đơn, bàn, kho, khuyến mãi, nhân sự, khách hàng, kiểm duyệt, pha chế, thu ngân và phục vụ. Những trường hợp tải chưa xong hoặc bị chuyển về đăng nhập được kiểm tra lại, không dùng để kết luận giao diện đạt.
5. Lỗi tràn phát hiện trong lượt rà: header, thẻ món, thanh nhân viên 320px, thẻ khuyến mãi 320px, cột phụ quản lý thực đơn 1366px và thanh toán có dữ liệu 320px. Đã sửa và đo lại từng trường hợp: chiều rộng nội dung bằng chiều rộng vùng hiển thị.
6. QR T01 mở đúng mã bàn T01. Sau cập nhật địa chỉ, ảnh QR thay đổi và liên kết Mở bàn dùng IP mới. 36 bàn có 36 ảnh QR. Không còn dòng thông báo cần xóa.
7. Đối chiếu API/UI trước tạo dữ liệu thử: **29 đơn, 36 bàn, 9 món, 13 nguyên liệu, 3 nguyên liệu sắp hết**. Dashboard hiển thị 0/36 bàn có khách/giữ chỗ, 0 đơn chờ và 0 đơn đang pha, phù hợp dữ liệu tại thời điểm kiểm tra.
8. Kiểm tra realtime bằng một bàn thử riêng: tạo qua API → quản lý tự tăng 36 lên 37; sửa tên qua API → giao diện tự đổi; xóa qua API → dashboard tự về 36. Không tải lại trang khi chờ sự kiện.
9. Chọn cà phê sữa đá 29.000đ + size M 5.000đ + thạch cà phê 6.000đ = 40.000đ/món; số lượng 2 = **80.000đ**. Giỏ và checkout giữ 50% đường/ít đá và bàn T01. Mã NAMTHANG10 giảm 8.000đ, còn **72.000đ**, dự kiến nhận 7 điểm. Chỉ kiểm tra preview, không tạo đơn thật trong bước UI này.
10. Không ghi nhận lỗi console trong lượt kiểm tra giao diện cuối. Giỏ thử đã được xóa qua giao diện, tài khoản thử đã đăng xuất. Dữ liệu hồi quy đã dọn, chênh lệch tồn kho bằng 0.

## Phạm vi và giới hạn

Đây là kiểm thử trên trình duyệt máy tính với thay đổi khung nhìn, không thay thế thử Safari/camera và bàn phím trên điện thoại thật. Không kiểm thử giao dịch ngân hàng thật hoặc hứa rằng toàn bộ ứng dụng không còn lỗi. Các tài liệu kiểm thử cũ ghi nhận phát hiện tại thời điểm trước sửa; không dùng kết quả cũ làm kết luận cho bản này.

QR là ảnh chứa địa chỉ cố định: nếu mạng cấp IP khác sau này, phải đổi địa chỉ QR và tải/in lại ảnh. Docker giữ mã nguồn đã dựng và dữ liệu ứng dụng; không giữ cố định IP do router cấp.

## Dọn thư mục và bản nộp

Các bản sao SQL, ảnh/PDF dùng kiểm tra tài liệu, hai ZIP ERD trùng nội dung và script HTTPS tạm không dùng đã được chuyển ra thư mục sao lưu bên ngoài dự án. Giữ nguyên tài liệu Word/sơ đồ nguồn để nộp báo cáo riêng.

Chạy `prepare-submission.ps1` để tạo thư mục/ZIP mã nguồn nộp riêng. Gói này có frontend, backend, gateway, hạ tầng, cấu hình mẫu, hướng dẫn và kiểm thử hiện tại; không chứa `.env` thật, Docker volume, snapshot SQL, node_modules, target hoặc dist. AI/VNPay cần cấu hình riêng nếu demo những chức năng đó trên máy khác.

## Bổ sung ảnh minh họa trong ngày 12/12/2026

Chỉ thay những vị trí dùng trùng ảnh cho nội dung khác nhau: Bạc xỉu, trà sữa trân châu, bánh flan và hai bài viết vốn dùng lại ảnh lớn của trang chủ. Sáu ảnh món còn lại giữ nguyên. Danh sách/chi tiết của cùng một món hoặc bài viết vẫn dùng cùng ảnh.

Kiểm tra: 9 sản phẩm tạo ra 9 URL ảnh riêng; trình duyệt xác nhận cả 9 ảnh món tải thành công. Hai ảnh bài viết mới cũng tải thành công; 5 URL ảnh mới trả HTTP 200. Frontend build và triển khai Docker thành công. Ảnh quản lý tự tải lên/nhập URL được ưu tiên, chỉ bỏ qua 9 đường dẫn SVG mẫu cũ không tồn tại. Nguồn ảnh ghi trong frontend/IMAGE_CREDITS.md.

## Sửa chữ nút danh mục bị chìm khi chạm

Giới hạn màu hover nâu cho nút chưa chọn; nút đã chọn giữ chữ trắng/nền nâu ở hover, active và focus-visible. Bổ sung aria-pressed cho trạng thái lựa chọn. Build frontend thành công; chọn lần lượt cả 8 danh mục, trạng thái chọn đúng. Trình duyệt xác nhận nút được chọn và đang hover có chữ rgb(255,255,255) trên nền rgb(81,59,47); kiểm tra thêm khung nhìn 375px với nút Cà phê, chữ trắng hiển thị rõ. Không thay đổi dữ liệu ứng dụng.

## Chỉnh giao diện ngày 14/12/2026

Đã bỏ icon Gợi ý vận hành, icon Thêm bàn mới, ô nhập địa chỉ và nút Cập nhật QR. Gỡ state/handler chỉ dùng cho biểu mẫu đã bỏ. Nút Thêm món căn giữa đúng với tiêu đề (tâm đo được cùng 235,6px). Các nút Tải QR, Mở bàn và xóa cùng cao 36px; hai nút chữ rộng bằng nhau, không xuống dòng. Frontend build và cập nhật Docker thành công; trình duyệt xác nhận không còn nút/ô QR và icon Thêm bàn mới.

Yêu cầu một ảnh QR dùng vĩnh viễn trên các mạng Wi-Fi khác nhau cần URL HTTPS cố định trỏ về dịch vụ truy cập được qua Internet. Mã token bàn đã lưu ổn định trong DB, nhưng IP LAN do router cấp không cố định (14/12 kiểm tra là 192.168.1.31). Chưa có URL triển khai cố định được xác minh để đáp ứng yêu cầu này; không xem các thay đổi giao diện trên là đã giải quyết truy cập qua mọi mạng.

## Tự nhận IP cho QR — bổ sung ngày 14/12/2026

Đã thực hiện phương án Docker local tự nhận IP, không cần thao tác tạo QR thủ công sau khi đổi mạng. watch-demo-network.ps1 chọn IP IPv4 của adapter vật lý đang hoạt động, ưu tiên Wi-Fi, cập nhật runtime JSON theo mạng hiện tại. install-demo-network.ps1 đăng ký chạy ẩn tại HKCU Run và khởi động ngay; có tùy chọn gỡ cài đặt. Frontend đọc JSON không cache, kiểm tra định kỳ và tạo lại ảnh QR khi địa chỉ đổi. Không còn dùng IP cũ trong localStorage hoặc build làm địa chỉ QR localhost.

Kiểm chứng:
- 6/6 kiểm thử Node cho localhost, thay đổi mạng, public origin, địa chỉ sai và trường hợp chưa có IP.
- Windows worker thực sự chạy bằng powershell.exe, có PID và đăng ký Run của người dùng hiện tại.
- Nginx phục vụ /runtime/lan.json với no-store, địa chỉ thật http://192.168.1.31:5180.
- Mở quản lý bằng localhost tự có 36 QR trỏ IP thật.
- Mô phỏng đổi địa chỉ qua runtime fixture: trang đang mở tự đổi liên kết và ảnh QR sang IP fixture, không tải lại trang và không bấm nút. Không đổi mạng Windows thật trong thử nghiệm này.
- Khôi phục worker: trang tự quay lại IP thật. Sau restart container frontend và reload trang, QR vẫn trỏ IP thật.
- Mở đích QR T01 qua IP thật nhận đúng Bàn T01, không ghi nhận lỗi console.
- Đã khôi phục đăng ký tự chạy và tiến trình worker sau thử nghiệm. Chưa khởi động lại toàn bộ máy Windows hoặc thử trực tiếp một Wi-Fi khác; chức năng chạy sau đăng nhập đã được kiểm tra cấu hình đăng ký, không báo là đã thử reboot thật.

Phương án này tự cập nhật QR HIỂN THỊ trên trang quản lý, không làm ảnh QR đã in/tải tự thay đổi. Cùng Wi-Fi vẫn cần mạng cho phép các thiết bị truy cập nhau. Không mở dịch vụ lên Internet và không thay đổi cấu hình router.

## Tạo đơn hộ khách, định lượng và tiêu đề — 14/12/2026

- Bỏ các dòng phụ trang trí phía trên tiêu đề ở quản lý, nhân sự, khách hàng, kiểm duyệt, khuyến mãi, kho, nhật ký pha chế; giữ nhãn số liệu và ô nhập. Bỏ icon Nguyên liệu; thanh tìm kiếm và nút thêm cách 12 px, cao 46 px trên máy tính.
- Tạo đơn hộ khách mở trang nhân viên riêng, giỏ riêng; server lưu waiterId là người tạo, customerId null cho khách vãng lai. Đơn tại bàn, thanh toán tại quầy; chặn dùng điểm của nhân viên và phương thức online trong luồng này. Mua cá nhân theo luồng khách vẫn giữ người mua. Chưa bổ sung chọn tài khoản thành viên cho khách vãng lai.
- Chặn định lượng dưới 0,01 hoặc quá 2 số thập phân ở frontend và API thêm/sửa, phù hợp numeric(38,2). Có hướng dẫn nhập; dòng Kem cheese của Bạc xỉu đã lưu 0 được hiển thị trống để nhập lại. Không tự đoán định lượng hoặc xóa dữ liệu thật.
- Maven verify inventory-service và order-service thành công, gồm 13 trường hợp định lượng và 4 bài kiểm thử mới về tạo đơn hộ khách, cùng các bài cũ của order-service.
- Kiểm thử API thực tế 27/27, kết quả tại staff-order-recipe-results.json; chỉ tạo bàn/đơn/công thức QA tạm, đã xóa và hoàn biến động kho của chính đơn QA. Không để đơn QA trong lịch sử nhân viên.
- Trình duyệt: nút tạo đơn đi đúng màn hình nhân viên; chọn S, 50% đường, ít đá cho cà phê giá 29.000đ, giỏ riêng hiển thị tổng 29.000đ. Không bấm gửi đơn trên bàn thật; tạo đơn thành công được thử qua API với bàn QA tạm.
- Viewport 375px: vùng nội dung thực 360px, scrollWidth 360px, các panel rộng 336px; không tràn ngang. Tiêu đề Nhân sự/Khách hàng không còn kicker. Nhập 0,0001 và lưu hiện lỗi đúng.
- Phát hiện gateway gọi IP container order cũ sau recreate gây 502 chập chờn. Bổ sung KONG_DNS_VALID_TTL=1 bên cạnh stale TTL để override TTL DNS; đã recreate gateway, restart frontend. Sau sửa 20/20 yêu cầu tải đơn qua frontend HTTP 200. Tham khảo: https://developer.konghq.com/gateway/configuration/#dns_valid_ttl . Không báo là đã thử reboot máy thật.
- Tách phần gợi ý thành section riêng; cách tiêu đề Thực đơn 36px trên desktop, 28px trên mobile; bỏ dòng GỢI Ý CÁ NHÂN HÓA, giữ Dành cho bạn.
- Ba nút nổi AI/liên hệ/nhạc: đã tư vấn gom thành nút Hỗ trợ; chưa thay giao diện khi người dùng còn đang hỏi phương án.

Bổ sung kiểm tra UI: tiêu đề Thực đơn cách phần gợi ý 36px tại viewport 1366px và 28px tại 375px. Mép trái phần gợi ý/tiêu đề/bộ lọc cùng 68,31px trên desktop, cùng 14px trên mobile; không tràn ngang. Dòng GỢI Ý CÁ NHÂN HÓA đã biến mất. Đường kẻ head-actions đã bỏ, computed border-left-width 0px. Đặt lịch mới chỉ xuất hiện khi đang xem lịch/đơn hiện có, không hiện ở chế độ đặt mới vốn đã mở; chuyển chế độ có focus và cuộn tới chọn thời gian. Đã kiểm tra thực tế trường hợp chưa có lịch: không còn nút thừa, phần chọn thời gian vẫn hiện. Chưa tạo lịch QA để thao tác nhánh xem lịch đang hiệu lực trong kiểm tra UI lần này. SƠ ĐỒ BÀN và GIỮ BÀN đổi sang nâu #80563f.

Kiểm tra cuối: SƠ ĐỒ BÀN và GIỮ BÀN T05 đều có computed color rgb(128,86,63). Ba nút đầu trang menu/tài khoản/giỏ đều 46×46px, cùng tọa độ y, cách nhau 10px ở viewport 1366 và 375; không tràn ngang. Menu tài khoản vẫn mở và hiển thị tên/email. Nút đăng nhập khi chưa đăng nhập dùng cùng kích thước qua CSS, chưa thử riêng phiên khách ẩn danh trong lượt cuối.

## Hoàn tất tiện ích và kiểm thử lại

Phần này thay thế trạng thái còn chờ xử lý của các mục nhạc/tiện ích và Kem cheese ở trên.

- Đã gom AI, liên hệ và nhạc vào một bảng. Theo góp ý tiếp theo, nút mở là nút tròn ba chấm 48×48px, tên truy cập Tiện ích và nhãn khi hover/focus. Ba lựa chọn có tên, cùng chiều cao 68px. Desktop mở cạnh nút; điện thoại mở thành bảng dưới màn hình, chạm ngoài/Đóng/Esc để đóng, giữ focus trong dialog và trả focus về nút mở. Tự đóng khi chuyển trang.
- Bỏ dòng ghi chú bản nhạc khỏi bảng, giữ nguồn và giấy phép trong frontend/IMAGE_CREDITS.md. Không có chữ svg hiển thị trong bảng khi kiểm tra DOM.
- Sửa trạng thái âm thanh theo lựa chọn mới nhất của người dùng. Không tự phát khi mở trang; có trạng thái đang tải và cho phép hủy ngay. Yêu cầu play cũ hoàn tất/chạy lỗi sau khi đã tắt không bật lại nhạc hoặc ghi đè yêu cầu mới. Đồng bộ sự kiện playing/pause/error với giao diện; dừng nhạc khi rời layout khách.
- 7/7 kiểm thử Node cho nhạc: không autoplay, bật/tắt, hủy trong lúc tải, promise cũ trả chậm, thử lại sau lỗi, đồng bộ pause/error và gỡ subscription.
- Đã thử trên trình duyệt thật: AI trả lời câu hỏi dưới 40.000đ, có gợi ý và giá; liên hệ hiện đúng kênh, không gọi điện/nhắn tin thật; bật nhạc rồi tắt được, đóng/mở bảng vẫn tắt. Đã trả nhạc về tắt trước khi kết thúc. Tab/Shift+Tab giữ focus; Esc và chạm ngoài đóng được.
- Responsive 320px: vùng nội dung 305px, scrollWidth 305px; bảng rộng khoảng 304,8px và ba lựa chọn cao 68px. Trước đó đã kiểm tra 375px và desktop 1366px. Không ghi nhận console error ở tab kiểm tra.
- Người dùng đã chọn xóa Kem cheese khỏi công thức Bạc xỉu. Đã sao lưu riêng dòng 21 ngoài gói nộp, kiểm tra đúng productId=2, nguyên liệu Kem cheese, số lượng=0 rồi xóa qua API. Đọc lại API và UI còn đúng Cà phê hạt 0,02 kg và Sữa tươi 0,12 L; không đổi tồn kho và không đoán số lượng.

Kiểm thử lại sau loạt chỉnh sửa:
- Bộ hồi quy: 97/97, qa/fix-regression-results.json. Cleanup thành công, stockDifferences rỗng.
- Tạo đơn hộ khách và định lượng: 28/28, qa/staff-order-recipe-results.json. Đã thay id công thức cũ bằng fixture riêng; bổ sung kiểm tra sau yêu cầu cập nhật sai, giá trị lưu vẫn 0,29. Fixture bàn/đơn/công thức đã dọn.
- QR: 6/6, qa/qr-network.test.mjs.
- Nhạc: 7/7, qa/ambient-controller.test.mjs.
- Đối chiếu tổng quan với API: doanh thu hôm nay/tuần/tháng 0, 29 đơn toàn bộ, 36 bàn, 0 bàn đang dùng/giữ, 3 nguyên liệu chạm ngưỡng; giao diện hiển thị đúng các số đang kiểm tra. Kiểm tra sau thời điểm chuyển ngày theo Asia/Saigon, không dùng ngày máy chủ UTC cho bộ lọc giao diện.

Giới hạn: không thực hiện giao dịch ngân hàng thật, không khởi động lại toàn bộ Windows hoặc chuyển Wi-Fi vật lý trong lượt này. Kiểm thử trình duyệt dùng viewport để kiểm tra responsive, không thay thế thử trực tiếp trên mọi mẫu điện thoại. Các kết quả trên xác nhận phạm vi đã kiểm tra, không phải cam kết phần mềm không còn bất kỳ lỗi nào.

## Chữ đại diện tài khoản — 15/12/2026

Nút tài khoản khi đăng nhập dùng một chữ cái viết hoa của tên gọi (từ cuối của họ tên), ví dụ Nguyễn Văn Trung → T; đồng bộ với avatar trong menu. Nếu thiếu họ tên, lấy tên đăng nhập rồi phần trước @ của email. Khách chưa đăng nhập vẫn dùng biểu tượng người dùng. Build frontend thành công. Trình duyệt với Administrator hiển thị A ở desktop và 375px, nút giữ 46×46px, không tràn ngang; menu vẫn mở và hiện đúng tên/email.

## Căn nút Thêm món — 15/12/2026

Chuyển Thêm món từ hàng tiêu đề xuống cùng hàng tìm kiếm. Hai thành phần cao 46px, cách 12px; tìm kiếm co giãn chiếm phần còn lại. Dưới 560px xếp hai hàng đủ rộng. Docker frontend build thành công và đã recreate. Chưa xác minh bằng screenshot cuối vì người dùng đang thao tác chuyển trang trong Edge; không can thiệp luồng tạo đơn đang mở.

## Mã đơn tràn thẻ bàn — 15/12/2026

Sửa cả hai nhánh thẻ đơn tại Phục vụ & bàn: bố trí mã/tổng tiền và trạng thái thành hàng riêng; min-width 0, overflow-wrap anywhere cho mã dài, không cắt mất mã. Nút thao tác trong thẻ được xuống dòng nếu thiếu chỗ. Docker frontend build và recreate thành công. Đã tải lại Edge, kiểm tra trực tiếp bàn T06 có mã UUID dài: mã nằm trong thẻ, trạng thái bên dưới, không chồng sang bàn T07. Không sửa dữ liệu đơn thật.

## Tràn thẻ thu ngân — 15/12/2026

Bổ sung CSS giới hạn min-width ở lane/list/grid/card; mã đơn h3 xuống dòng bằng overflow-wrap anywhere, trạng thái tách hàng, tổng tiền cho phép wrap, các phương thức thanh toán và nút xác nhận có thể xuống dòng trong thẻ. Áp dụng cả ba cột thu ngân. Build Docker thành công, frontend đã recreate. Chưa có screenshot xác nhận bản mới vì người dùng chuyển sang ứng dụng khác lúc kiểm tra; dừng điều khiển để không ảnh hưởng thao tác. Không thay đổi thanh toán hoặc dữ liệu đơn.

## Tách thanh toán và kết thúc lượt ngồi — 15/12/2026

- Trả trước cho đơn tại bàn được ghi nhận ở CREATED/CONFIRMED/PREPARING mà không tự chuyển trạng thái pha chế. Thu ngân hiển thị các đơn tiền mặt tại bàn chưa thanh toán và nút Thu tiền trước khi chưa phục vụ.
- Thu tiền/hoàn tất hóa đơn giữ bàn OCCUPIED, không tự CLEANING. Khi món của đơn trả trước được phục vụ, bàn cũng giữ OCCUPIED. Hoàn tất đơn đã trả trước không tạo thêm bản ghi thanh toán.
- Với bàn không còn đơn đang hoạt động: Khách đã rời bàn gọi API depart; server chặn nếu còn hóa đơn chưa hoàn tất. Sau đó CLEANING; nhân viên xác nhận Đã dọn xong — mở bàn mới AVAILABLE.
- Lượt đặt bàn có sẵn: Khách đã rời bàn kết thúc reservation và giữ CLEANING do backend trả về; đã bỏ thao tác frontend tự mở AVAILABLE ngay sau complete.
- Không tự đổi các bàn đã CLEANING từ dữ liệu thật trước khi sửa vì không thể biết khách thực sự còn ngồi hay đã rời.
- Maven verify order-service thành công, gồm 5 kiểm thử mới về trả trước, thanh toán sau, không thu hai lần, điều kiện khách rời bàn và không thu tiền đơn đã kết thúc.
- API thực tế: 38/38 tại staff-order-recipe-results.json; luồng trả trước qua xác nhận/pha/xong/hoàn tất vẫn giữ bàn, một payment, sau depart mới cleaning, sau dọn mới available. Fixture đã dọn, không thay đổi đơn thật.
- Hồi quy chạy lại 97/97; cleanup thành công, tồn kho fixture khôi phục khớp baseline. Frontend Docker build thành công và đã cập nhật. Chưa thao tác trực tiếp các nút thu tiền trên đơn thật trong trình duyệt.

## Google/Facebook — đang cấu hình nhà cung cấp

Đã thay hai nút thông báo bằng luồng OAuth Authorization Code ở backend. Thêm SocialIdentity lưu provider/subject duy nhất và user liên quan; tạo mới CUSTOMER với mật khẩu ngẫu nhiên; không tự ghép email trùng, chặn tài khoản khóa. State gắn cookie HttpOnly và tiêu thụ Redis một lần, TTL 5 phút; Google PKCE S256. Callback đổi code máy chủ, đọc hồ sơ; ticket frontend 60 giây, một lần và ràng buộc cookie; JWT/refresh không nằm trên URL redirect. Origin/callback cố định theo SOCIAL_SITE_URL (HTTPS hoặc localhost dev), không lấy Host/IP tùy ý.

Docker/.env.example và services/identity-service/SOCIAL_LOGIN.md đã bổ sung cấu hình. Phone/LAN cần HTTPS và callback được nhà cung cấp chấp nhận, không tự đổi theo QR LAN. Facebook không cấp email thì người dùng cần đăng ký bằng form; chưa có linking vào tài khoản đã tồn tại.

Kiểm chứng: identity Maven verify 14/14 (5 SocialAccountTest, 9 SocialLoginTest), gồm giả lập trao đổi code Google/Facebook, state/cookie sai, replay, PKCE, profile thiếu email, email trùng, tài khoản khóa, origin không hợp lệ, hủy consent và cấu hình trống. Frontend build thành công, đã recreate identity/frontend. Smoke thật trên Docker trả providers=false khi thiếu khóa; nút báo chưa cấu hình, ticket sai bị từ chối và callback lỗi có redirect an toàn. Bộ hồi quy cũ 97/97, fixture đã cleanup, tồn kho không chênh lệch.

Thiết lập trên máy người dùng: Google Cloud đã đăng nhập, project hiện có Default Gemini Project; đã điền bản nháp Năm Tháng Coffee Demo, External/Testing, email tài khoản hiện tại cho hỗ trợ/liên hệ. Đang dừng trước checkbox chấp nhận Google API Services User Data Policy và Create; chưa tạo OAuth Client ID/Secret. Meta Developers đang ở màn hình Tiếp tục bằng Facebook, cần chủ tài khoản đăng nhập. Không nhận hoặc lưu mật khẩu Google/Facebook. Chưa đăng nhập thật qua nhà cung cấp và chưa tuyên bố chức năng hoàn tất.

## Đã nối khóa Google thật

Người dùng cung cấp JSON OAuth Web client từ Downloads. Đã xác nhận origin http://localhost:5180 và callback /api/auth/social/google/callback khớp, lấy Client ID/Secret trực tiếp vào .env (không in khóa ra công cụ/chat), recreate identity-service. GET /api/auth/social/providers trả google=true, facebook=false. Nút Google trên website thật chuyển tới accounts.google.com/v3/signin/accountchooser và hiện Chọn tài khoản, không lỗi redirect_uri/client_id tại bước này. Dừng ở chọn tài khoản để chủ tài khoản tự xác thực/cho phép. Chưa nhận callback thành công hoặc xác nhận tạo tài khoản social thật. Không đóng gói file JSON/secret, đã quét ZIP hiện có không chứa secret hay .env thật.
