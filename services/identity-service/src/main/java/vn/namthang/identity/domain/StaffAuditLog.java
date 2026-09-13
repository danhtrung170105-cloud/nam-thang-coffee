package vn.namthang.identity.domain;

import jakarta.persistence.*;
import java.time.Instant;

/** Nhật ký độc lập với tài khoản để vẫn giữ được lịch sử sau khi tài khoản bị xoá. */
@Entity
@Table(name = "staff_audit_logs")
public class StaffAuditLog {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  public Long actorId;
  public String actorName;
  public Long targetUserId;
  public String targetName;
  public String action;

  @Column(length = 1000)
  public String detail;

  public Instant createdAt = Instant.now();

  public StaffAuditLog() {}

  public StaffAuditLog(Long actorId, String actorName, User target, String action, String detail) {
    this.actorId = actorId;
    this.actorName = actorName;
    this.targetUserId = target.id;
    this.targetName = target.fullName;
    this.action = action;
    this.detail = detail;
  }
}
