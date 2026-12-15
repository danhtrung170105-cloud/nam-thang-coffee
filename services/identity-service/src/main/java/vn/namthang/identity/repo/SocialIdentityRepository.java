package vn.namthang.identity.repo;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.namthang.identity.domain.SocialIdentity;

public interface SocialIdentityRepository extends JpaRepository<SocialIdentity,Long> {
  Optional<SocialIdentity> findByProviderAndSubject(String provider,String subject);
}
