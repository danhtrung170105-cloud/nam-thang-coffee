# Đăng ký/đăng nhập bằng Google và Facebook

Hai nút dùng Authorization Code flow. Đăng nhập lần đầu tạo khách hàng; các lần sau nhận diện bằng cặp nhà cung cấp + subject. Không nhận email/role do frontend tự gửi để cấp phiên. Secret và token của nhà cung cấp chỉ dùng tại máy chủ.

## Docker local trên máy tính

Điền vào `.env` ở thư mục gốc (không nộp file này):

```dotenv
SOCIAL_SITE_URL=http://localhost:5180
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=
FACEBOOK_GRAPH_VERSION=v22.0
```

Google: tạo OAuth client loại Web application. Authorized JavaScript origin `http://localhost:5180`. Authorized redirect URI `http://localhost:5180/api/auth/social/google/callback`. Tên ứng dụng Năm Tháng Coffee Demo. Chỉ yêu cầu `openid email profile`; giữ Testing và thêm tài khoản Google dùng để demo vào Test users nếu Google yêu cầu. Không bật dịch vụ trả phí hoặc billing chỉ để đăng nhập.

Facebook: ứng dụng có use case Facebook Login cho người dùng. Cấu hình Website và Valid OAuth Redirect URI `http://localhost:5180/api/auth/social/facebook/callback` nếu portal cho phép localhost development. Bật chế độ development, thêm tài khoản demo vào app roles/testers và hoàn tất lời mời. Nếu Meta yêu cầu HTTPS cho ứng dụng hoặc URL đang dùng, phải cung cấp tên miền HTTPS hợp lệ rồi đổi cả SOCIAL_SITE_URL và callback. Không tự thay `http` thành `https` trên server chưa có TLS.

Khởi động cấu hình sau khi nhập khóa:

```powershell
docker compose -p nam-thang-coffee-main -f docker-compose.microservices.yml up -d --build identity-service frontend
```

Khách nhấn nút trên chính địa chỉ SOCIAL_SITE_URL. Trường hợp mở qua IP Wi-Fi sẽ được nhắc dùng địa chỉ đã đăng ký; OAuth không tự đổi callback theo IP mạng như QR.

## An toàn và hành vi khi có lỗi

- State ngẫu nhiên lưu Redis 5 phút, gắn cookie HttpOnly, SameSite=Lax. Callback kiểm tra nhà cung cấp và cookie; state chỉ dùng một lần. Google dùng PKCE S256.
- Máy chủ đổi code lấy token, gọi hồ sơ nhà cung cấp. Google yêu cầu email_verified. Facebook cần email để đăng ký mới; nếu người dùng không có/chưa cho phép chia sẻ email, đăng ký bằng email trên website.
- Email đã có tài khoản nội bộ hoặc thuộc tài khoản mạng xã hội khác không được tự ghép. Người dùng đăng nhập bằng phương thức gốc. Chưa có chức năng liên kết nhà cung cấp vào tài khoản hiện hữu.
- Tài khoản bị khóa không được cấp phiên. Tài khoản mới luôn CUSTOMER, mật khẩu ngẫu nhiên không được hiển thị, thiếu điện thoại có thể bổ sung tại thông tin tài khoản.
- JWT/refresh token không xuất hiện trên URL chuyển hướng. Callback đưa một ticket sống 60 giây trong fragment, đổi một lần có kiểm tra cookie rồi xóa fragment. Cookie chỉ hoạt động cùng origin website/API; cấu hình Docker proxy đã đáp ứng.
- Nếu chưa có Client ID/Secret thật, nút trả thông báo chưa cấu hình; không tạo tài khoản giả và không báo đăng nhập thành công.

## Kiểm thử

Docker build identity-service chạy `mvn verify`. Các lớp SocialLoginTest và SocialAccountTest dùng nhà cung cấp giả lập để kiểm tra state, PKCE, cookie-binding, replay, callback sai, đăng ký mới, email trùng và tài khoản khóa. Đây không thay thế thử OAuth bằng tài khoản thật sau khi cấu hình app trên Google/Meta.

Nguồn: [Google web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [Google OIDC](https://developers.google.com/identity/openid-connect/reference), [Facebook manual login](https://developers.facebook.com/docs/facebook-login/manually-build-a-login-flow/).
