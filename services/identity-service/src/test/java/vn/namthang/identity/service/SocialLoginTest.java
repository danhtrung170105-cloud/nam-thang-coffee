package vn.namthang.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import vn.namthang.identity.domain.User;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class SocialLoginTest {
  final StringRedisTemplate redis=mock(StringRedisTemplate.class);
  @SuppressWarnings("unchecked") final ValueOperations<String,String> values=mock(ValueOperations.class);
  final SocialAccountService accounts=mock(SocialAccountService.class);
  final Map<String,String> store=new HashMap<>();
  SocialLoginService service;MockRestServiceServer server;
  @BeforeEach void setup() {
    when(redis.opsForValue()).thenReturn(values);
    doAnswer(i->{store.put(i.getArgument(0),i.getArgument(1));return null;}).when(values).set(anyString(),anyString(),any(Duration.class));
    when(values.get(anyString())).thenAnswer(i->store.get(i.getArgument(0)));
    when(values.getAndDelete(anyString())).thenAnswer(i->store.remove(i.getArgument(0)));
    var builder=RestClient.builder();server=MockRestServiceServer.bindTo(builder).build();
    var clients=Map.of("google",new SocialLoginService.Client("test-id","test-secret","https://accounts.google.com/o/oauth2/v2/auth","https://oauth2.googleapis.com/token","https://openidconnect.googleapis.com/v1/userinfo"),
      "facebook",new SocialLoginService.Client("fb-id","fb-secret","https://www.facebook.com/v22.0/dialog/oauth","https://graph.facebook.com/v22.0/oauth/access_token","https://graph.facebook.com/v22.0/me"));
    service=new SocialLoginService(redis,new ObjectMapper(),accounts,"http://localhost:5180",clients,builder.build());
  }
  @Test void authorizationHasStateExactCallbackAndGooglePkceWithoutSecret() {
    var start=service.start("google","http://localhost:5180");
    assertTrue(start.url().contains("code_challenge_method=S256"));assertTrue(start.url().contains("state="+start.state()));
    assertTrue(start.url().contains("response_type=code"));assertFalse(start.url().contains("test-secret"));
    assertEquals("http://localhost:5180/api/auth/social/google/callback",service.callback("google"));
    verify(values).set(anyString(),anyString(),eq(Duration.ofMinutes(5)));
  }
  @Test void rejectsUnknownProviderAndExternalReturnOrigin() {
    assertThrows(IllegalArgumentException.class,()->service.start("evil","http://localhost:5180"));
    assertThrows(IllegalArgumentException.class,()->service.start("google","https://evil.example"));verifyNoInteractions(accounts);
  }
  @Test void wrongBrowserCannotConsumeState() {
    var start=service.start("google","http://localhost:5180");
    assertThrows(IllegalArgumentException.class,()->service.finish("google",start.state(),"x".repeat(43),"code"));
    assertEquals(1,store.size());server.verify();verifyNoInteractions(accounts);
  }
  @Test void expiredAndReplayedStatesAreRejectedWithoutProviderCalls() {
    var start=service.start("google","http://localhost:5180");store.clear();
    assertThrows(IllegalArgumentException.class,()->service.finish("google",start.state(),start.binding(),"code"));
    assertThrows(IllegalArgumentException.class,()->service.exchange("x".repeat(43),start.binding()));server.verify();
  }
  @Test void callbackFromWrongProviderCannotBeUsed() {
    var start=service.start("google","http://localhost:5180");
    assertThrows(IllegalArgumentException.class,()->service.finish("facebook",start.state(),start.binding(),"code"));server.verify();
  }
  @Test void cancellationDoesNotCreateUser() {
    var start=service.start("google","http://localhost:5180");
    assertThrows(IllegalArgumentException.class,()->service.finish("google",start.state(),start.binding(),null));verifyNoInteractions(accounts);server.verify();
  }
  @Test void googleCodeIsExchangedServerSideAndTicketIsBrowserBoundAndSingleUse() {
    var start=service.start("google","http://localhost:5180");
    server.expect(requestTo("https://oauth2.googleapis.com/token")).andExpect(method(HttpMethod.POST))
      .andExpect(content().string(org.hamcrest.Matchers.containsString("code_verifier=")))
      .andRespond(withSuccess("{\"access_token\":\"provider-token\"}",MediaType.APPLICATION_JSON));
    server.expect(requestTo("https://openidconnect.googleapis.com/v1/userinfo")).andExpect(header("Authorization","Bearer provider-token"))
      .andRespond(withSuccess("{\"sub\":\"subject-1\",\"email\":\"a@example.test\",\"email_verified\":true,\"name\":\"Trung\"}",MediaType.APPLICATION_JSON));
    User user=new User();user.id=9L;
    when(accounts.signIn("google","subject-1","a@example.test","Trung",true)).thenReturn(user);
    String ticket=service.finish("google",start.state(),start.binding(),"code");
    assertThrows(IllegalArgumentException.class,()->service.exchange(ticket,"x".repeat(43)));
    assertEquals(9L,service.exchange(ticket,start.binding()));
    assertThrows(IllegalArgumentException.class,()->service.exchange(ticket,start.binding()));
    assertThrows(IllegalArgumentException.class,()->service.finish("google",start.state(),start.binding(),"code"));
    server.verify();verify(accounts,times(1)).signIn(any(),any(),any(),any(),anyBoolean());
  }
  @Test void facebookGetsProfileWithBearerAndAppSecretProof() {
    var start=service.start("facebook","http://localhost:5180");
    server.expect(requestTo("https://graph.facebook.com/v22.0/oauth/access_token")).andExpect(method(HttpMethod.POST))
      .andRespond(withSuccess("{\"access_token\":\"fb-token\"}",MediaType.APPLICATION_JSON));
    server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://graph.facebook.com/v22.0/me?fields=id,name,email&appsecret_proof=")))
      .andExpect(header("Authorization","Bearer fb-token"))
      .andRespond(withSuccess("{\"id\":\"fb-subject\",\"email\":\"a@example.test\",\"name\":\"Trung\"}",MediaType.APPLICATION_JSON));
    User user=new User();user.id=11L;
    when(accounts.signIn("facebook","fb-subject","a@example.test","Trung",true)).thenReturn(user);
    String ticket=service.finish("facebook",start.state(),start.binding(),"code");
    assertEquals(11L,service.exchange(ticket,start.binding()));server.verify();
  }
  @Test void disabledProviderFailsBeforeCreatingStateOrExternalRedirect() {
    var disabled=new SocialLoginService(redis,new ObjectMapper(),accounts,"http://localhost:5180","","","","","v22.0");
    assertFalse(disabled.enabled("google"));assertThrows(IllegalStateException.class,()->disabled.start("google","http://localhost:5180"));assertTrue(store.isEmpty());
  }
}
