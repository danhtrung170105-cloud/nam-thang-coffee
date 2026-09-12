package vn.namthang.ai.service;

import vn.namthang.ai.client.CatalogClient;
import vn.namthang.ai.client.CatalogClient.ProductInfo;
import vn.namthang.ai.client.CatalogClient.PromotionInfo;
import vn.namthang.ai.embedding.EmbeddingService;
import vn.namthang.ai.repo.KnowledgeChunkRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Đồng bộ dữ liệu THẬT (menu, khuyến mãi còn hiệu lực, FAQ tĩnh) từ catalog-service vào bảng
 * knowledge_chunks, đây là bước "Indexing" của RAG — build lại định kỳ chứ không nhúng trực
 * tiếp trong prompt mỗi lần chat (khác bản gốc: bản gốc AiService.buildSystemPrompt() nhét
 * TOÀN BỘ menu vào system prompt ở MỌI câu hỏi; ở đây RagService chỉ lấy top-K đoạn liên
 * quan nhất qua tìm kiếm vector — đây chính là điểm "nâng cấp thành RAG thật"). Chạy 1 lần
 * lúc khởi động (ApplicationReadyEvent) để có dữ liệu ngay, sau đó lặp lại theo
 * ai.sync-interval-ms.
 */
@Service
public class KnowledgeSyncService {
  private static final Logger log = LoggerFactory.getLogger(KnowledgeSyncService.class);
  private static final String SRC_PRODUCT = "PRODUCT";
  private static final String SRC_PROMOTION = "PROMOTION";
  private static final String SRC_FAQ = "FAQ";

  private final CatalogClient catalog;
  private final EmbeddingService embeddings;
  private final KnowledgeChunkRepository chunks;

  public KnowledgeSyncService(CatalogClient catalog, EmbeddingService embeddings, KnowledgeChunkRepository chunks) {
    this.catalog = catalog;
    this.embeddings = embeddings;
    this.chunks = chunks;
  }

  @EventListener(ApplicationReadyEvent.class)
  public void onStartup() {
    syncAll();
  }

  @Scheduled(fixedDelayString = "${ai.sync-interval-ms:300000}")
  public void syncScheduled() {
    syncAll();
  }

  public void syncAll() {
    try {
      syncProducts();
    } catch (Exception e) {
      log.warn("Đồng bộ sản phẩm từ catalog-service thất bại (sẽ thử lại ở chu kỳ sau): {}", e.getMessage());
    }
    try {
      syncPromotions();
    } catch (Exception e) {
      log.warn("Đồng bộ khuyến mãi từ catalog-service thất bại (sẽ thử lại ở chu kỳ sau): {}", e.getMessage());
    }
    syncFaq();
  }

  private void syncProducts() {
    Set<String> seen = new HashSet<>();
    for (ProductInfo p : catalog.allProducts()) {
      if (!p.available()) continue;
      String id = String.valueOf(p.id());
      seen.add(id);
      StringBuilder content = new StringBuilder();
      content.append("Món: ").append(p.name());
      if (p.category() != null && p.category().name() != null) content.append(" (danh mục: ").append(p.category().name()).append(")");
      content.append(". Giá: ").append(formatVnd(p.basePrice())).append(".");
      if (p.description() != null && !p.description().isBlank()) content.append(" Mô tả: ").append(p.description());
      upsertIfChanged(SRC_PRODUCT, id, content.toString());
    }
    for (String staleId : chunks.findSourceIds(SRC_PRODUCT)) {
      if (!seen.contains(staleId)) chunks.delete(SRC_PRODUCT, staleId);
    }
  }

  private void syncPromotions() {
    Set<String> seen = new HashSet<>();
    for (PromotionInfo promo : catalog.activePromotions()) {
      String id = String.valueOf(promo.id());
      seen.add(id);
      String discount = "PERCENT".equalsIgnoreCase(promo.type())
          ? promo.value() + "%"
          : formatVnd(promo.value());
      StringBuilder content = new StringBuilder();
      content.append("Mã khuyến mãi ").append(promo.code()).append(": ");
      if (promo.description() != null && !promo.description().isBlank()) content.append(promo.description()).append(". ");
      content.append("Giảm ").append(discount);
      if (promo.minOrderTotal() != null && promo.minOrderTotal().compareTo(BigDecimal.ZERO) > 0) {
        content.append(" cho đơn từ ").append(formatVnd(promo.minOrderTotal()));
      }
      content.append(".");
      upsertIfChanged(SRC_PROMOTION, id, content.toString());
    }
    for (String staleId : chunks.findSourceIds(SRC_PROMOTION)) {
      if (!seen.contains(staleId)) chunks.delete(SRC_PROMOTION, staleId);
    }
  }

  /** Thông tin tĩnh về quán — không đổi thường xuyên nên không cần lấy từ service nào khác, khai trực tiếp tại đây (giống các câu trả lời cố định trong AiService bản gốc). */
  private void syncFaq() {
    Map<String, String> faq = new LinkedHashMap<>();
    faq.put("hours", "Quán Năm Tháng mở cửa từ 7:00 đến 22:00 tất cả các ngày trong tuần, kể cả cuối tuần và lễ.");
    faq.put("address", "Năm Tháng hiện có mặt gần các khu vực trường đại học — khách xem địa chỉ chi tiết trong mục Liên hệ trên website.");
    faq.put("wifi", "Quán có wifi miễn phí cho khách ngồi lại học bài/làm việc, mật khẩu wifi được dán tại quầy thu ngân.");
    faq.forEach((id, content) -> upsertIfChanged(SRC_FAQ, id, content));
  }

  private void upsertIfChanged(String sourceType, String sourceId, String content) {
    String hash = sha256(content);
    if (chunks.findHash(sourceType, sourceId).map(hash::equals).orElse(false)) {
      return; // Nội dung không đổi -> không gọi lại API embedding (tiết kiệm quota/chi phí).
    }
    float[] embedding = embeddings.embedDocument(content);
    chunks.upsert(sourceType, sourceId, content, hash, embedding);
  }

  private String sha256(String text) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] bytes = digest.digest(text.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder();
      for (byte b : bytes) sb.append(String.format("%02x", b));
      return sb.toString();
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  private String formatVnd(BigDecimal amount) {
    return String.format(Locale.US, "%,dđ", amount.longValue()).replace(",", ".");
  }
}
