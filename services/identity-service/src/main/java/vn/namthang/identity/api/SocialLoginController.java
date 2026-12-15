package vn.namthang.identity.api;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.web.bind.annotation.*;
import vn.namthang.identity.api.dto.AuthDtos.AuthResponse;
import vn.namthang.identity.repo.UserRepository;
import vn.namthang.identity.security.JwtService;
import vn.namthang.identity.security.RefreshTokenService;
import vn.namthang.identity.service.LoyaltyClient;
import vn.namthang.identity.service.SocialLoginService;
import vn.namthang.identity.exception.ApiException;
import java.util.Map;

@RestController
@RequestMapping("/api/auth/social")
public class SocialLoginController {
  private static final String COOKIE="namthang_social";
  private final SocialLoginService social;
  private final UserRepository users;
  private final JwtService jwt;
  private final RefreshTokenService refresh;
  private final LoyaltyClient loyalty;
  public record StartRequest(@NotBlank String origin) {}
  public record ExchangeRequest(@NotBlank String ticket) {}
  public SocialLoginController(SocialLoginService social,UserRepository users,JwtService jwt,RefreshTokenService refresh,LoyaltyClient loyalty) {
    this.social=social;this.users=users;this.jwt=jwt;this.refresh=refresh;this.loyalty=loyalty;
  }
  @GetMapping("/providers")
  public Map<String,Object> providers(){return Map.of("google",social.enabled("google"),"facebook",social.enabled("facebook"),"siteUrl",social.site());}
  @PostMapping("/{provider}/start")
  public Map<String,String> start(@PathVariable String provider,@Valid @RequestBody StartRequest body,HttpServletResponse response) {
    var result=social.start(provider,body.origin());
    cookie(response,result.binding(),360);
    response.setHeader("Cache-Control","no-store");
    return Map.of("authorizationUrl",result.url());
  }
  @GetMapping("/{provider}/callback")
  public void callback(@PathVariable String provider,@RequestParam(required=false) String state,
      @RequestParam(required=false) String code,@CookieValue(name=COOKIE,required=false) String binding,HttpServletResponse response) throws java.io.IOException {
    response.setHeader("Cache-Control","no-store");response.setHeader("Referrer-Policy","no-referrer");
    String fragment;
    try {
      fragment="ticket="+social.finish(provider,state,binding,code);
    }catch(Exception e){
      // Do not expose provider tokens, codes or remote HTTP error bodies in redirects/logs.
      String message=e instanceof IllegalArgumentException || e instanceof IllegalStateException || e instanceof ApiException
          ? e.getMessage():"Không thể xác minh đăng nhập. Vui lòng thử lại.";
      fragment="error="+java.net.URLEncoder.encode(message,java.nio.charset.StandardCharsets.UTF_8);
      cookie(response,"",0);
    }
    response.sendRedirect(social.site()+"/auth/social/callback#"+fragment);
  }
  @PostMapping("/exchange")
  public AuthResponse exchange(@Valid @RequestBody ExchangeRequest body,@CookieValue(name=COOKIE,required=false) String binding,HttpServletResponse response) {
    Long id=social.exchange(body.ticket(),binding);
    var user=users.findById(id).orElseThrow(()->ApiException.unauthorized("Tài khoản không còn tồn tại"));
    if(!user.active)throw ApiException.unauthorized("Tài khoản đã bị khóa");
    cookie(response,"",0);response.setHeader("Cache-Control","no-store");
    return new AuthResponse(jwt.generateAccess(user.email,user.role.name(),user.id),refresh.issue(user.id),user.id,user.email,user.username,user.fullName,user.role.name(),loyalty.balanceOf(user.id));
  }
  private void cookie(HttpServletResponse response,String value,long seconds) {
    response.addHeader(HttpHeaders.SET_COOKIE,ResponseCookie.from(COOKIE,value).httpOnly(true).secure(social.secure())
      .sameSite("Lax").path("/api/auth/social").maxAge(seconds).build().toString());
  }
}
