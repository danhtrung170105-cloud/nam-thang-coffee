package vn.namthang.identity.domain;

import jakarta.persistence.*;

@Entity
@Table(name="social_identities", uniqueConstraints=@UniqueConstraint(columnNames={"provider", "subject"}))
public class SocialIdentity {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
  public Long id;
  @Column(nullable=false, length=20) public String provider;
  @Column(nullable=false) public String subject;
  @ManyToOne(optional=false)
  @org.hibernate.annotations.OnDelete(action=org.hibernate.annotations.OnDeleteAction.CASCADE)
  public User user;
}
