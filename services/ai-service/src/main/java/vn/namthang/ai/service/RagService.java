package vn.namthang.ai.service;

import vn.namthang.ai.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.ai.api.dto.DashboardDtos.ProductRank;
import vn.namthang.ai.client.CatalogClient;
import vn.namthang.ai.client.CatalogClient.ProductInfo;
import vn.namthang.ai.embedding.EmbeddingService;
import vn.namthang.ai.repo.KnowledgeChunkRepository;
import vn.namthang.ai.repo.KnowledgeChunkRepository.SearchResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tương đương bản gốc (vn.namthang.service.AiService) nhưng chat() nay là RAG THẬT:
 * embed câu hỏi -> tìm top-K đoạn liên quan nhất trong knowledge_chunks bằng vector cosine
 * (KnowledgeChunkRepository.searchSimilar, do KnowledgeSyncService lập chỉ mục định kỳ) ->
 * CHỈ đưa các đoạn đó vào system prompt cho LLM — khác bản gốc luôn nhét TOÀN BỘ menu vào
 * mọi câu hỏi (không có bước "truy hồi"/retrieval nào cả, chỉ là nhúng ngữ cảnh cố định).
 * recommend() giữ nguyên là bộ lọc quy tắc trên dữ liệu thật (không cần vector search vì đây
 * là lọc có cấu trúc theo tiêu chí, không phải tìm kiếm ngữ nghĩa tự do). managerInsight()
 * giữ nguyên 100% phép tính bản gốc — không dùng LLM, không dùng RAG (đúng như bản gốc).
 */
@Service
public class RagService {
  private static final Pattern PRICE_PATTERN =
      Pattern.compile("(\\d{2,3})([.,]?\\d{3})?\\s*(k|nghìn|ngàn|đ|d|vnd)", Pattern.CASE_INSENSITIVE);

  private final CatalogClient catalog;
  private final EmbeddingService embeddings;
  private final KnowledgeChunkRepository chunks;
  private final AnthropicClient llm;
  private final int retrievalTopK;

  public RagService(CatalogClient catalog, EmbeddingService embeddings, KnowledgeChunkRepository chunks,
      AnthropicClient llm, @Value("${ai.retrieval-top-k:6}") int retrievalTopK) {
    this.catalog = catalog;
    this.embeddings = embeddings;
    this.chunks = chunks;
    this.llm = llm;
    this.retrievalTopK = retrievalTopK;
  }

  public record Recommendation(List<ProductInfo> suggestions, String message) {}

  public Recommendation recommend(String query) {
    String text = query == null ? "" : query.toLowerCase(Locale.ROOT);
    List<ProductInfo> available = catalog.allProducts().stream().filter(ProductInfo::available).toList();

    List<ProductInfo> candidates = available.stream()
        .filter(p -> !text.contains("không cà phê") || !categoryIs(p, "cà phê"))
        .filter(p -> !(text.contains("ít ngọt") || text.contains("không đường"))
            || categoryIs(p, "trà") || categoryIs(p, "matcha") || categoryIs(p, "nước ép"))
        .filter(p -> !text.contains("sinh tố") || categoryIs(p, "sinh tố"))
        .filter(p -> !text.contains("matcha") || categoryIs(p, "matcha"))
        .filter(p -> !text.contains("trà sữa") || categoryIs(p, "trà sữa"))
        .filter(p -> !(text.contains("bánh") || text.contains("ăn nhẹ")) || categoryIs(p, "bánh") || categoryIs(p, "đồ ăn nhẹ"))
        .toList();

    BigDecimal maxPrice = extractPrice(text);
    if (maxPrice != null) {
      candidates = candidates.stream().filter(p -> p.basePrice().compareTo(maxPrice) <= 0).toList();
    }

    if (candidates.isEmpty()) candidates = available;
    List<ProductInfo> top = candidates.stream()
        .sorted(Comparator.comparing(ProductInfo::basePrice))
        .limit(3)
        .toList();

    if (top.isEmpty()) {
      return new Recommendation(List.of(), "Hiện quán chưa có món nào đang phục vụ, bạn quay lại sau nhé.");
    }
    StringBuilder msg = new StringBuilder("Gợi ý từ menu hiện có của Năm Tháng: ");
    msg.append(String.join(", ", top.stream().map(p -> p.name() + " (" + formatVnd(p.basePrice()) + ")").toList()));
    msg.append(".");
    return new Recommendation(top, msg.toString());
  }

  public String chat(String message, DashboardResponse dashboard) {
    List<SearchResult> retrieved = List.of();
    try {
      float[] queryEmbedding = embeddings.embedQuery(message);
      retrieved = chunks.searchSimilar(queryEmbedding, retrievalTopK);
    } catch (Exception ignored) {
      // knowledge_chunks có thể rỗng lúc mới khởi động (chưa kịp đồng bộ lần đầu) -> rơi xuống rule-based bên dưới.
    }

    if (llm.isConfigured() && !retrieved.isEmpty()) {
      String answer = llm.ask(buildSystemPrompt(retrieved, dashboard), message);
      if (answer != null) return answer.trim();
    }

    return ruleBasedReply(message, dashboard);
  }

  /** Bộ trả lời quy tắc — dùng khi chưa cấu hình ANTHROPIC_API_KEY hoặc gọi LLM lỗi, giữ hành vi đúng như bản gốc để không bao giờ "không trả lời được". */
  private String ruleBasedReply(String message, DashboardResponse dashboard) {
    String text = message == null ? "" : message.toLowerCase(Locale.ROOT);

    if (text.contains("giờ mở cửa") || text.contains("mấy giờ")) {
      return "Năm Tháng mở cửa từ 7:00 đến 22:00 tất cả các ngày trong tuần, kể cả cuối tuần và lễ.";
    }
    if (text.contains("địa chỉ") || text.contains("ở đâu")) {
      return "Năm Tháng hiện có mặt gần các khu vực trường đại học — bạn xem địa chỉ chi tiết trong mục Liên hệ nhé.";
    }
    if (text.contains("wifi")) {
      return "Quán có wifi miễn phí cho khách ngồi lại học bài/làm đồ án, mật khẩu wifi dán tại quầy thu ngân.";
    }
    if (text.contains("bán chạy") || text.contains("best seller") || text.contains("hot")) {
      if (dashboard != null && !dashboard.topProducts().isEmpty()) {
        String names = String.join(", ", dashboard.topProducts().stream().map(ProductRank::productName).toList());
        return "Các món đang được khách gọi nhiều nhất gần đây: " + names + ".";
      }
      return "Chưa có đủ dữ liệu đơn hàng để xếp hạng món bán chạy.";
    }
    if (text.contains("menu") || text.contains("thực đơn") || text.contains("có món gì")) {
      long count = catalog.allProducts().stream().filter(ProductInfo::available).count();
      return "Menu hiện có " + count + " món đang phục vụ, gồm cà phê, trà, trà sữa, matcha, nước ép, sinh tố và đồ ăn nhẹ. Bạn muốn tìm món theo khẩu vị hay mức giá nào?";
    }

    Recommendation rec = recommend(text);
    return rec.message();
  }

  /** Nhận xét ngắn cho Manager dựa trên số liệu bán hàng thật — port y hệt bản gốc, không dùng LLM. */
  public String managerInsight(DashboardResponse dashboard) {
    if (dashboard.topProducts().isEmpty()) return "Chưa có đủ dữ liệu đơn hàng hoàn tất để phân tích.";
    StringBuilder sb = new StringBuilder();
    ProductRank best = dashboard.topProducts().get(0);
    sb.append("Món bán chạy nhất là \"").append(best.productName()).append("\" với ")
        .append(best.quantitySold()).append(" ly đã bán, mang lại ").append(formatVnd(best.revenue())).append(" doanh thu. ");
    if (!dashboard.slowProducts().isEmpty()) {
      ProductRank worst = dashboard.slowProducts().get(0);
      sb.append("Ngược lại, \"").append(worst.productName()).append("\" đang bán chậm nhất (")
          .append(worst.quantitySold()).append(" ly) — cân nhắc khuyến mãi hoặc gỡ khỏi menu nếu tiếp tục ế. ");
    }
    if (dashboard.summary().lowStockItems() > 0) {
      sb.append("Đang có ").append(dashboard.summary().lowStockItems()).append(" nguyên liệu sắp hết, nên nhập thêm sớm.");
    }
    return sb.toString();
  }

  /** Ngữ cảnh (RAG) truyền cho LLM — CHỈ chứa các đoạn được truy hồi (retrieved), không phải toàn bộ knowledge base. */
  private String buildSystemPrompt(List<SearchResult> retrieved, DashboardResponse dashboard) {
    StringBuilder context = new StringBuilder();
    for (SearchResult r : retrieved) {
      context.append("- ").append(r.content()).append("\n");
    }

    StringBuilder sb = new StringBuilder();
    sb.append("Bạn là trợ lý AI của quán cà phê Năm Tháng. Trả lời ngắn gọn (2-4 câu), thân thiện, ")
        .append("bằng tiếng Việt. CHỈ dùng thông tin dưới đây (được truy hồi từ cơ sở dữ liệu thật của ")
        .append("quán), TUYỆT ĐỐI không tự bịa món, giá, hoặc thông tin không có trong danh sách. Nếu ")
        .append("thông tin không đủ để trả lời, hãy nói rõ là chưa có thông tin thay vì đoán.\n\n")
        .append("Thông tin liên quan:\n").append(context);

    if (dashboard != null && !dashboard.topProducts().isEmpty()) {
      sb.append("\nMón bán chạy gần đây: ")
          .append(String.join(", ", dashboard.topProducts().stream().map(ProductRank::productName).toList()))
          .append(".");
    }
    return sb.toString();
  }

  private boolean categoryIs(ProductInfo p, String name) {
    return p.category() != null && p.category().name() != null && p.category().name().equalsIgnoreCase(name);
  }

  private BigDecimal extractPrice(String text) {
    Matcher m = PRICE_PATTERN.matcher(text);
    if (!m.find()) return null;
    String number = m.group(1);
    String unit = m.group(3).toLowerCase(Locale.ROOT);
    long value = Long.parseLong(number);
    if (unit.equals("k") || unit.equals("nghìn") || unit.equals("ngàn")) value *= 1000;
    return BigDecimal.valueOf(value);
  }

  private String formatVnd(BigDecimal amount) {
    return String.format(Locale.US, "%,dđ", amount.longValue()).replace(",", ".");
  }
}
