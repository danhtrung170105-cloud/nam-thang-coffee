package vn.namthang.identity.service;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.namthang.identity.domain.*;
import vn.namthang.identity.repo.*;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SocialAccountTest {
  final UserRepository users=mock(UserRepository.class);
  final SocialIdentityRepository identities=mock(SocialIdentityRepository.class);
  final PasswordEncoder encoder=mock(PasswordEncoder.class);
  final SocialAccountService service=new SocialAccountService(users,identities,encoder);
  @Test void createsOnlyCustomerWithRandomUnusableLocalPassword() {
    when(encoder.encode(any())).thenReturn("random-password-hash");
    User user=service.signIn("google","google-subject","NEW@example.test","Nguyễn Văn Trung",true);
    assertEquals("new@example.test",user.email);assertEquals(Role.CUSTOMER,user.role);
    assertTrue(user.username.startsWith("social_"));assertNull(user.phone);
    verify(identities).saveAndFlush(argThat(i->i.user==user&&i.subject.equals("google-subject")));
  }
  @Test void existingEmailNeverSilentlyGrantsLocalOrStaffAccountAccess() {
    when(users.existsByEmail("owner@example.test")).thenReturn(true);
    assertThrows(RuntimeException.class,()->service.signIn("google","subject","owner@example.test","Owner",true));
    verify(users,never()).saveAndFlush(any());verify(identities,never()).saveAndFlush(any());
  }
  @Test void refusesUnverifiedOrMissingEmailAndMissingSubject() {
    assertThrows(IllegalArgumentException.class,()->service.signIn("google","s","a@example.test","A",false));
    assertThrows(IllegalArgumentException.class,()->service.signIn("facebook","s",null,"A",true));
    assertThrows(IllegalArgumentException.class,()->service.signIn("facebook",null,"a@example.test","A",true));
    verify(users,never()).saveAndFlush(any());
  }
  @Test void returningSocialUserUsesProviderSubjectRatherThanChangedEmail() {
    User user=new User();user.id=2L;
    SocialIdentity identity=new SocialIdentity();identity.user=user;
    when(identities.findByProviderAndSubject("facebook","s")).thenReturn(Optional.of(identity));
    assertSame(user,service.signIn("facebook","s",null,"Changed name",false));
    verifyNoInteractions(users,encoder);
  }
  @Test void lockedSocialUserCannotSignIn() {
    User user=new User();user.active=false;
    SocialIdentity identity=new SocialIdentity();identity.user=user;
    when(identities.findByProviderAndSubject("google","s")).thenReturn(Optional.of(identity));
    assertThrows(RuntimeException.class,()->service.signIn("google","s","a@example.test","A",true));
  }
}
