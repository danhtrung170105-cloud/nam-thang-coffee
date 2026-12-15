KIỂM THỬ HIỆN TẠI — 12/12/2026

Đọc BAO_CAO_GIAO_DIEN_VA_DONG_BO.md để xem thay đổi, kiểm chứng và giới hạn.
fix-regression-results.json: kết quả API mới nhất (97/97).
order-unit-results.txt: Maven verify order-service (10/10).

Chạy kiểm thử trên Docker local, từ thư mục gốc:
  node qa/regression-fixes.mjs
  node qa/regression-fixes.mjs --cleanup

Bộ kiểm thử tạo dữ liệu riêng. Luôn chạy cleanup sau khi kiểm tra; cleanup chỉ
xóa fixture của phiên đó và khôi phục phần tồn kho do fixture làm thay đổi.
Không chạy đồng thời với người đang thao tác dữ liệu để đối chiếu tồn kho chính xác.

Các kết quả/runner lịch sử đã chuyển ra thư mục sao lưu bên ngoài dự án.
Không nộp .env thật hoặc snapshot DB. Dùng prepare-submission.ps1 tạo gói mã nguồn.

Kiểm tra tự nhận địa chỉ QR: node --test qa/qr-network.test.mjs (6 ca).

Kiểm thử bổ sung: node qa/staff-order-recipe.mjs (38 ca API); node --test qa/ambient-controller.test.mjs (7 ca nhạc).
Bộ hồi quy 97 ca đã được chạy lại sau các sửa giao diện và tạo đơn hộ khách; fixture đã cleanup, không chênh lệch tồn kho.
