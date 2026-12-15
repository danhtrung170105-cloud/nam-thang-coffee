package vn.namthang.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import vn.namthang.identity.domain.User;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;

@Service
public class SocialLoginService {
  public record Client(String id,String secret,String authorize,String token,String profile) {}
  public record Start(String state,String binding,String url) {}
  public record Pending(String provider,String binding,String verifier) {}
  public record Ticket(Long userId,String binding) {}
  private final StringRedisTemplate redis;
  private final ObjectMapper json;
  private final SocialAccountService accounts;
  private final String site;
  private final Map<String,Client> clients;
  private final RestClient http;
  private final SecureRandom random=new SecureRandom();
  @org.springframework.beans.factory.annotation.Autowired
  public SocialLoginService(StringRedisTemplate redis,ObjectMapper json,SocialAccountService accounts,
      @Value("${app.social.site-url:http://localhost:5180}") String site,
      @Value("${app.social.google-id:}") String googleId,@Value("${app.social.google-secret:}") String googleSecret,
      @Value("${app.social.facebook-id:}") String facebookId,@Value("${app.social.facebook-secret:}") String facebookSecret,
      @Value("${app.social.facebook-version:v22.0}") String facebookVersion) {
    this.redis=redis;this.json=json;this.accounts=accounts;
    URI origin=URI.create(site);
    if(origin.getHost()==null || origin.getUserInfo()!=null || origin.getQuery()!=null || origin.getFragment()!=null
       || !(origin.getPath().isEmpty() || origin.getPath().equals("/"))
       || !("https".equals(origin.getScheme()) || "http".equals(origin.getScheme()) && ("localhost".equals(origin.getHost()) || "127.0.0.1".equals(origin.getHost())))) {
      throw new IllegalArgumentException("SOCIAL_SITE_URL phải là HTTPS hoặc http://localhost:5180 khi chạy local");
    }
    if(!facebookVersion.matches("v[0-9]+\\.0"))throw new IllegalArgumentException("Phiên bản Facebook Graph API không hợp lệ");
    this.site=site.replaceAll("/+$", "");
    clients=Map.of("google",new Client(googleId,googleSecret,"https://accounts.google.com/o/oauth2/v2/auth","https://oauth2.googleapis.com/token","https://openidconnect.googleapis.com/v1/userinfo"),
      "facebook",new Client(facebookId,facebookSecret,"https://www.facebook.com/"+facebookVersion+"/dialog/oauth","https://graph.facebook.com/"+facebookVersion+"/oauth/access_token","https://graph.facebook.com/"+facebookVersion+"/me"));
    var factory=new SimpleClientHttpRequestFactory();factory.setConnectTimeout(10000);factory.setReadTimeout(10000);
    http=RestClient.builder().requestFactory(factory).build();
  }
  SocialLoginService(StringRedisTemplate redis,ObjectMapper json,SocialAccountService accounts,String site,Map<String,Client> clients,RestClient http) {
    this.redis=redis;this.json=json;this.accounts=accounts;this.site=site;this.clients=clients;this.http=http;
  }
  public String site(){return site;}
  public boolean secure(){return site.startsWith("https://");}
  public String callback(String provider){client(provider);return site+"/api/auth/social/"+provider+"/callback";}
  private Client client(String provider) {
    Client c=clients.get(provider);if(c==null)throw new IllegalArgumentException("Nhà cung cấp không được hỗ trợ");return c;
  }
  public boolean enabled(String provider){Client c=client(provider);return !c.id().isBlank()&&!c.secret().isBlank();}
  public Start start(String provider,String origin) {
    Client c=client(provider);
    if(!enabled(provider))throw new IllegalStateException("Chưa cấu hình kết nối "+(provider.equals("google")?"Google":"Facebook")+". Quản trị viên cần thêm thông tin ứng dụng OAuth.");
    if(!site.equals(origin))throw new IllegalArgumentException("Hãy mở website tại "+site+" để đăng nhập bằng mạng xã hội");
    String state=nonce(),binding=nonce(),verifier=nonce();
    put("state",state,new Pending(provider,hash(binding),verifier),Duration.ofMinutes(5));
    var url=UriComponentsBuilder.fromUriString(c.authorize()).queryParam("client_id",c.id())
      .queryParam("redirect_uri",callback(provider)).queryParam("response_type","code").queryParam("state",state)
      .queryParam("scope",provider.equals("google")?"openid email profile":"email,public_profile");
    if(provider.equals("google"))url.queryParam("code_challenge",hash(verifier)).queryParam("code_challenge_method","S256").queryParam("prompt","select_account");
    return new Start(state,binding,url.build().encode().toUriString());
  }
  public String finish(String provider,String state,String binding,String code) {
    Client c=client(provider);
    Pending pending=consume("state",state,binding,Pending.class);
    if(!provider.equals(pending.provider()))throw new IllegalArgumentException("Phiên đăng nhập không khớp nhà cung cấp");
    if(code==null || code.isBlank() || code.length()>4096)throw new IllegalArgumentException("Bạn đã hủy hoặc chưa cho phép đăng nhập");
    var form=new LinkedMultiValueMap<String,String>();
    form.add("client_id",c.id());form.add("client_secret",c.secret());form.add("redirect_uri",callback(provider));form.add("code",code);form.add("grant_type","authorization_code");
    if(provider.equals("google"))form.add("code_verifier",pending.verifier());
    Map<?,?> token=http.post().uri(c.token()).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(Map.class);
    if(token==null || !(token.get("access_token") instanceof String access) || access.isBlank())throw new IllegalStateException("Không xác minh được kết quả đăng nhập");
    String profileUrl=provider.equals("facebook")?c.profile()+"?fields=id,name,email&appsecret_proof="+proof(access,c.secret()):c.profile();
    Map<?,?> profile=http.get().uri(profileUrl).headers(h->h.setBearerAuth(access)).retrieve().body(Map.class);
    if(profile==null)throw new IllegalStateException("Không lấy được hồ sơ đăng nhập");
    String subject=string(profile.get(provider.equals("google")?"sub":"id"));
    boolean verified=provider.equals("google")?Boolean.TRUE.equals(profile.get("email_verified")):profile.get("email") instanceof String;
    User user=accounts.signIn(provider,subject,string(profile.get("email")),string(profile.get("name")),verified);
    String ticket=nonce();put("ticket",ticket,new Ticket(user.id,hash(binding)),Duration.ofSeconds(60));return ticket;
  }
  public Long exchange(String ticket,String binding){return consume("ticket",ticket,binding,Ticket.class).userId();}
  private <T> T consume(String type,String token,String binding,Class<T> clazz) {
    if(token==null || !token.matches("[A-Za-z0-9_-]{43}") || binding==null || !binding.matches("[A-Za-z0-9_-]{43}"))throw new IllegalArgumentException("Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.");
    String key="social:"+type+":"+hash(token),raw=redis.opsForValue().get(key);
    if(raw==null)throw new IllegalArgumentException("Phiên đăng nhập đã hết hạn hoặc đã được sử dụng");
    try {
      T value=json.readValue(raw,clazz);
      String expected=value instanceof Pending p?p.binding():((Ticket)value).binding();
      if(!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),hash(binding).getBytes(StandardCharsets.UTF_8)))throw new IllegalArgumentException("Phiên đăng nhập không khớp trình duyệt");
      if(redis.opsForValue().getAndDelete(key)==null)throw new IllegalArgumentException("Phiên đăng nhập đã được sử dụng");
      return value;
    }catch(java.io.IOException e){throw new IllegalStateException("Không đọc được phiên đăng nhập");}
  }
  private void put(String type,String token,Object value,Duration ttl) {
    try{redis.opsForValue().set("social:"+type+":"+hash(token),json.writeValueAsString(value),ttl);}
    catch(java.io.IOException e){throw new IllegalStateException("Không tạo được phiên đăng nhập");}
  }
  private String nonce(){byte[] b=new byte[32];random.nextBytes(b);return Base64.getUrlEncoder().withoutPadding().encodeToString(b);}
  static String hash(String value){try{return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
  private static String proof(String token,String secret){try{var mac=javax.crypto.Mac.getInstance("HmacSHA256");mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));return java.util.HexFormat.of().formatHex(mac.doFinal(token.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
  private static String string(Object value){return value instanceof String s?s:null;}
}
