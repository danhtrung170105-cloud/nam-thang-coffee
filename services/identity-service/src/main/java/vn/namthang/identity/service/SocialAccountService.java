package vn.namthang.identity.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.namthang.identity.domain.*;
import vn.namthang.identity.repo.*;
import vn.namthang.identity.exception.ApiException;
import java.util.Locale;
import java.util.UUID;

@Service
public class SocialAccountService {
  private final UserRepository users;
  private final SocialIdentityRepository identities;
  private final PasswordEncoder encoder;
  public SocialAccountService(UserRepository users,SocialIdentityRepository identities,PasswordEncoder encoder) {
    this.users=users;this.identities=identities;this.encoder=encoder;
  }
  @Transactional
  public User signIn(String provider,String subject,String email,String name,boolean verified) {
    if (subject==null || subject.isBlank() || subject.length()>255) throw new IllegalArgumentException("Nhà cung cấp không trả về mã tài khoản hợp lệ");
    var existing=identities.findByProviderAndSubject(provider,subject);
    if(existing.isPresent()) {
      User user=existing.get().user;
      if(!user.active) throw ApiException.unauthorized("Tài khoản đã bị khóa");
      return user;
    }
    if(!verified || email==null || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || email.length()>254) {
      throw new IllegalArgumentException("Cần cho phép chia sẻ email đã xác minh để tạo tài khoản. Bạn có thể đăng ký bằng email trên website.");
    }
    email=email.trim().toLowerCase(Locale.ROOT);
    // Never silently attach a provider to an existing local or staff account by email.
    if(users.existsByEmail(email)) throw ApiException.conflict("Email đã có tài khoản. Vui lòng đăng nhập bằng mật khẩu của tài khoản đó; hệ thống không tự ghép tài khoản.");
    User user=new User(email,encoder.encode(UUID.randomUUID()+"-"+UUID.randomUUID()),
        name==null || name.isBlank()?"Khách hàng":name.substring(0,Math.min(name.length(),80)),Role.CUSTOMER);
    user.username="social_"+UUID.randomUUID().toString().replace("-", "");
    users.saveAndFlush(user);
    SocialIdentity identity=new SocialIdentity();identity.provider=provider;identity.subject=subject;identity.user=user;
    identities.saveAndFlush(identity);
    return user;
  }
}
