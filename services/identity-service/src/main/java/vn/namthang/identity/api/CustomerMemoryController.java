package vn.namthang.identity.api;

import vn.namthang.identity.domain.CustomerMemory;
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
  public record MemoryResponse(Long id, Long authorId, String authorName, String title, String content, String imageUrl, Instant createdAt, Instant updatedAt, int likes) {}
  private MemoryResponse dto(CustomerMemory memory) { return new MemoryResponse(memory.id, memory.author.id, memory.author.fullName, memory.title, memory.content, memory.imageUrl, memory.createdAt, memory.updatedAt, memory.likes); }

  @GetMapping
  public List<MemoryResponse> all() { return memories.findAllByOrderByCreatedAtDesc().stream().map(this::dto).toList(); }

  @GetMapping("/{id}")
  public MemoryResponse one(@PathVariable Long id) { return dto(memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"))); }

  @PostMapping
  @PreAuthorize("hasRole('CUSTOMER')")
  public MemoryResponse create(@AuthenticationPrincipal CurrentUser principal, @RequestBody MemoryRequest body) {
    CustomerMemory memory = new CustomerMemory(); memory.author = current(principal); apply(memory, body); return dto(memories.save(memory));
  }

  @PatchMapping("/{id}")
  @PreAuthorize("hasRole('CUSTOMER')")
  public MemoryResponse update(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal, @RequestBody MemoryRequest body) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm")); ensureOwner(memory, principal); apply(memory, body); memory.updatedAt = Instant.now(); return dto(memories.save(memory));
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void delete(@PathVariable Long id, @AuthenticationPrincipal CurrentUser principal) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm")); ensureOwner(memory, principal); memories.delete(memory);
  }

  @PostMapping("/{id}/like")
  @PreAuthorize("hasRole('CUSTOMER')")
  public MemoryResponse like(@PathVariable Long id) {
    CustomerMemory memory = memories.findById(id).orElseThrow(() -> new NoSuchElementException("Không tìm thấy kỷ niệm"));
    memory.likes += 1;
    return dto(memories.save(memory));
  }

  private User current(CurrentUser principal) { return users.findById(principal.id()).orElseThrow(() -> ApiException.unauthorized("Chưa đăng nhập")); }
  private void ensureOwner(CustomerMemory memory, CurrentUser principal) { if (!memory.author.id.equals(principal.id())) throw new ApiException(HttpStatus.FORBIDDEN, "Bạn chỉ có thể chỉnh sửa kỷ niệm của mình"); }
  private void apply(CustomerMemory memory, MemoryRequest body) { if (body == null || body.title() == null || body.content() == null || body.title().isBlank() || body.content().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng viết tiêu đề và nội dung"); memory.title = body.title().trim(); memory.content = body.content().trim(); memory.imageUrl = body.imageUrl() == null || body.imageUrl().isBlank() ? null : body.imageUrl().trim(); }
}
