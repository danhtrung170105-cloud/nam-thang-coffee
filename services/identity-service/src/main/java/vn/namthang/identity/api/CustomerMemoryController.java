package vn.namthang.identity.api;

import vn.namthang.identity.domain.CustomerMemory;
import vn.namthang.identity.domain.CustomerMemoryStatus;
import vn.namthang.identity.domain.User;
import vn.namthang.identity.exception.ApiException;
import vn.namthang.identity.repo.CustomerMemoryRepository;
import vn.namthang.identity.repo.UserRepository;
import vn.namthang.identity.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.NoSuchElementException;

/** Giữ nguyên y hệt bản gốc (vn.namthang.api.CustomerMemoryController). */
@RestController
@RequestMapping("/api/customer-memories")
public class CustomerMemoryController {
  private final CustomerMemoryRepository memories;
  private final UserRepository users;
  public CustomerMemoryController(CustomerMemoryRepository memories, UserRepository users) { this.memories = memories; this.users = users; }

  public record MemoryRequest(String title, String content, String imageUrl) {}
  public record MemoryResponse(Long id, Long authorId, String authorName, String title, String content, String imageUrl, Instant createdAt, Instant updatedAt, int likes, CustomerMemoryStatus status) {}
  private MemoryResponse dto(CustomerMemory memory) { return new MemoryResponse(memory.id, memory.author.id, memory.author.fullName, memory.title, memory.content, memory.imageUrl, memory.createdAt, memory.updatedAt, memory.likes, memory.status); }

  @GetMapping
  public List<MemoryResponse> all() { return memories.findPublicByStatus(CustomerMemoryStatus.APPROVED).stream().map(this::dto).toList(); }

  @GetMapping("/{id}")
  public MemoryResponse one(@PathVariable Long id) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"));
    if (memory.status != null && memory.status != CustomerMemoryStatus.APPROVED) throw new NoSuchElementException("Kỷ niệm đang chờ duyệt");
    return dto(memory);
  }

  @GetMapping("/moderation")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public List<MemoryResponse> moderation(@RequestParam(defaultValue = "PENDING") CustomerMemoryStatus status) {
    return memories.findByStatusOrderByCreatedAtDesc(status).stream().map(this::dto).toList();
  }

  @PostMapping
  @PreAuthorize("hasAnyRole('CUSTOMER','MANAGER','OWNER')")
  public MemoryResponse create(@AuthenticationPrincipal CurrentUser principal, @RequestBody MemoryRequest body) {
    User author = current(principal);
    if (memories.countByAuthorIdAndCreatedAtAfter(author.id, Instant.now().minus(24, ChronoUnit.HOURS)) >= 3) {
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Bạn chỉ có thể gửi tối đa 3 kỷ niệm trong 24 giờ. Vui lòng quay lại sau.");
    }
    CustomerMemory memory = new CustomerMemory(); memory.author = author; apply(memory, body); memory.status = CustomerMemoryStatus.PENDING; return dto(memories.save(memory));
  }

  @PatchMapping("/{id}")
  @PreAuthorize("isAuthenticated()")
  public MemoryResponse update(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal, @RequestBody MemoryRequest body) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm")); ensureOwner(memory, principal); apply(memory, body); memory.updatedAt = Instant.now(); memory.status = CustomerMemoryStatus.PENDING; return dto(memories.save(memory));
  }

  @PostMapping("/{id}/approve")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public MemoryResponse approve(@PathVariable Long id) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"));
    memory.status = CustomerMemoryStatus.APPROVED;
    memory.updatedAt = Instant.now();
    return dto(memories.save(memory));
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("isAuthenticated()")
  public void delete(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"));
    if (!isModerator(principal)) ensureOwner(memory, principal);
    memories.delete(memory);
  }

  @PostMapping("/{id}/like")
  @PreAuthorize("isAuthenticated()")
  public MemoryResponse like(@PathVariable Long id) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"));
    if (memory.status != null && memory.status != CustomerMemoryStatus.APPROVED) throw new ApiException(HttpStatus.NOT_FOUND, "Kỷ niệm chưa được công khai");
    memory.likes += 1;
    return dto(memories.save(memory));
  }

  private User current(CurrentUser principal) { return users.findById(principal.id()).orElseThrow(() -> ApiException.unauthorized("Chưa đăng nhập")); }
  private boolean isModerator(CurrentUser principal) { return "MANAGER".equals(principal.role()) || "OWNER".equals(principal.role()); }
  private void ensureOwner(CustomerMemory memory, CurrentUser principal) { if (!memory.author.id.equals(principal.id())) throw new ApiException(HttpStatus.FORBIDDEN, "Bạn chỉ có thể chỉnh sửa kỷ niệm của mình"); }
  private void apply(CustomerMemory memory, MemoryRequest body) {
    if (body == null || body.title() == null || body.content() == null || body.title().isBlank() || body.content().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng viết tiêu đề và nội dung");
    String title = body.title().trim(); String content = body.content().trim(); String imageUrl = body.imageUrl() == null || body.imageUrl().isBlank() ? null : body.imageUrl().trim();
    if (title.length() > 120 || content.length() > 4000) throw new ApiException(HttpStatus.BAD_REQUEST, "Tiêu đề hoặc nội dung vượt quá giới hạn cho phép");
    if (imageUrl != null && imageUrl.length() > 1_400_000) throw new ApiException(HttpStatus.BAD_REQUEST, "Ảnh quá lớn, vui lòng chọn ảnh dưới 1MB");
    memory.title = title; memory.content = content; memory.imageUrl = imageUrl;
  }
}
