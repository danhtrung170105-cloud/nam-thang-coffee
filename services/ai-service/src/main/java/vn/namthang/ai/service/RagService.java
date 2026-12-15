package vn.namthang.ai.service;

import vn.namthang.ai.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.ai.api.dto.DashboardDtos.ProductRank;
import vn.namthang.ai.client.CatalogClient;
import vn.namthang.ai.client.CatalogClient.ProductInfo;
import vn.namthang.ai.client.CatalogClient.PromotionInfo;
import vn.namthang.ai.client.InventoryClient;
import vn.namthang.ai.client.LoyaltyClient;
import vn.namthang.ai.embedding.EmbeddingService;
import vn.namthang.ai.repo.KnowledgeChunkRepository;
import vn.namthang.ai.repo.KnowledgeChunkRepository.SearchResult;
import vn.namthang.ai.security.CurrentUser;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tương đương bản gốc (vn.namthang.service.AiService) nhưng chat() nay là TRỢ LÝ CÓ HÀNH ĐỘNG
 * THẬT (agentic, dùng Gemini function-calling) thay vì chỉ trả lời chữ:
 *
 * - Trước đây: chat() chỉ gọi LLM 1 lượt (không có tool), và khi LLM không dùng được (chưa cấu
 *   hình / retrieval rỗng) thì rơi xuống ruleBasedReply() so khớp TỪ KHOÁ CỨNG — hỏi lệch cách
 *   diễn đạt một chút (vd "ít ngọt" thay vì "không đường") là không nhận ra, và không thể "làm"
 *   được gì cả (chỉ trả lời chữ).
 * - Nay: khi đã cấu hình GEMINI_API_KEY, runAgenticChat() đưa cho Gemini một bộ CÔNG CỤ
 *   (functionDeclarations) để tự quyết định khi nào cần tra cứu dữ liệu thật thay vì tự bịa —
 *   search_menu (tìm món), compare_menu_items (so sánh món), check_discount_code (tra mã giảm
 *   giá thật từ catalog-service), check_loyalty_points (tra điểm thật từ loyalty-service qua
 *   LoyaltyClient), và add_to_cart (thêm món thật vào giỏ hàng của khách — trả về "action" để
 *   FRONTEND thực thi trên CartContext, vì giỏ hàng chỉ tồn tại phía trình duyệt, ai-service
 *   không có DB giỏ hàng). Model tự hiểu ý khách bằng ngôn ngữ tự nhiên thay vì so khớp chuỗi
 *   cứng, nên đỡ "cứng ngắc" hơn nhiều — đồng thời KHÔNG thể bịa dữ liệu vì mọi con số/tên món
 *   đều phải qua tool đọc thật từ catalog/loyalty-service. ruleBasedReply()/recommend() vẫn được
 *   GIỮ NGUYÊN làm phương án dự phòng khi chưa cấu hình API key hoặc khi gọi LLM thất bại hoàn
 *   toàn — không bao giờ để khách "không được trả lời". managerInsight() giữ nguyên 100% phép
 *   tính bản gốc — không dùng LLM.
 */
@Service
public class RagService {
  private static final Pattern PRICE_PATTERN =
      Pattern.compile("(\\d{2,3})([.,]?\\d{3})?\\s*(k|nghìn|ngàn|đ|d|vnd)", Pattern.CASE_INSENSITIVE);
  private static final Pattern QUANTITY_PATTERN =
      Pattern.compile("\\b(\\d{1,4})\\s*(?:cốc|ly|món|phần)\\b", Pattern.CASE_INSENSITIVE);
  private static final int MAX_TOOL_ROUNDS = 3;
  private static final int MAX_SUGGESTIONS = 3;

  private final CatalogClient catalog;
  private final InventoryClient inventory;
  private final LoyaltyClient loyaltyClient;
  private final EmbeddingService embeddings;
  private final KnowledgeChunkRepository chunks;
  private final GeminiClient llm;
  private final int retrievalTopK;
  private final ObjectMapper mapper = new ObjectMapper();

  public RagService(CatalogClient catalog, InventoryClient inventory, LoyaltyClient loyaltyClient, EmbeddingService embeddings,
      KnowledgeChunkRepository chunks, GeminiClient llm, @Value("${ai.retrieval-top-k:6}") int retrievalTopK) {
    this.catalog = catalog;
    this.inventory = inventory;
    this.loyaltyClient = loyaltyClient;
    this.embeddings = embeddings;
    this.chunks = chunks;
    this.llm = llm;
    this.retrievalTopK = retrievalTopK;
  }

  public record Recommendation(List<ProductInfo> suggestions, String message) {}
  public record ChatTurn(String role, String text) {}

  /** Trả lời dữ liệu menu thật cho câu chỉ gồm tên món, thay vì để model viết lời mời mơ hồ. */
  private ChatOutcome productDetailsFromExactName(String message) {
    String asked = message == null ? "" : message.trim();
    if (asked.isBlank()) return null;
    ProductInfo product = catalog.allProducts().stream()
        .filter(p -> p.name() != null && p.name().equalsIgnoreCase(asked))
        .findFirst().orElse(null);
    if (product == null) return null;

    if (!product.available()) {
      return new ChatOutcome(product.name() + " có trong thực đơn nhưng hiện tạm hết do nguyên liệu chưa đủ. "
          + "Mình chưa thể nhận đặt món này lúc này.", List.of(), List.of());
    }
    String reply = product.name() + " có giá " + formatVnd(product.basePrice()) + ". "
        + (product.description() == null || product.description().isBlank()
            ? "Món hiện đang phục vụ." : product.description());
    try {
      Integer maximum = inventory.maxSellableQuantities().get(product.id());
      if (maximum != null) reply += " Theo tồn nguyên liệu hiện tại, quán còn pha được tối đa " + maximum
          + " phần; số này chưa giữ hàng.";
    } catch (Exception ignored) {
      // Thông tin menu vẫn đúng nếu inventory-service tạm gián đoạn; không tự đoán số lượng.
    }
    return new ChatOutcome(reply, List.of(product), List.of());
  }

  /** Hiểu tham chiếu như "70 cốc này" từ món AI vừa nhắc và kiểm tra giới hạn pha chế thật. */
  private ChatOutcome bulkAvailabilityFromContext(String message, List<ChatTurn> history) {
    if (message == null) return null;
    Matcher quantityMatch = QUANTITY_PATTERN.matcher(message.toLowerCase(Locale.ROOT));
    if (!quantityMatch.find()) return null;
    int requested;
    try {
      requested = Integer.parseInt(quantityMatch.group(1));
    } catch (NumberFormatException ignored) {
      return null;
    }
    if (requested < 1) return null;

    List<ProductInfo> products = catalog.allProducts();
    ProductInfo product = products.stream()
        .filter(p -> p.name() != null && message.toLowerCase(Locale.ROOT).contains(p.name().toLowerCase(Locale.ROOT)))
        .findFirst().orElse(null);
    if (product == null && history != null) {
      for (int index = history.size() - 1; index >= 0 && product == null; index--) {
        ChatTurn turn = history.get(index);
        if (!"ai".equalsIgnoreCase(turn.role()) || turn.text() == null) continue;
        String previousReply = turn.text().toLowerCase(Locale.ROOT);
        product = products.stream().filter(p -> p.name() != null && previousReply.contains(p.name().toLowerCase(Locale.ROOT)))
            .findFirst().orElse(null);
      }
    }
    if (product == null) return null;
    if (!product.available()) {
      return new ChatOutcome(product.name() + " hiện tạm hết do nguyên liệu chưa đủ nên chưa thể nhận "
          + requested + " phần.", List.of(), List.of());
    }
    try {
      Integer maximum = inventory.maxSellableQuantities().get(product.id());
      if (maximum == null) {
        return new ChatOutcome("Quán chưa có định lượng nguyên liệu đầy đủ cho " + product.name()
            + ", nên mình chưa thể xác nhận " + requested + " phần. Bạn vui lòng liên hệ quán để được kiểm tra.",
            List.of(product), List.of());
      }
      if (requested <= maximum) {
        return new ChatOutcome("Có thể phục vụ " + requested + " " + product.name() + ". Hệ thống kiểm tra theo tồn nguyên liệu hiện tại và còn pha được tối đa "
            + maximum + " phần. Đây mới là kiểm tra tồn kho, chưa giữ hàng hoặc tạo đơn.", List.of(product), List.of());
      }
      return new ChatOutcome("Chưa thể xác nhận " + requested + " " + product.name() + ". Theo tồn nguyên liệu hiện tại, quán pha được tối đa "
          + maximum + " phần; bạn cần giảm " + (requested - maximum) + " phần hoặc liên hệ quán để đặt trước.", List.of(product), List.of());
    } catch (Exception ignored) {
      return new ChatOutcome("Mình chưa thể kiểm tra tồn nguyên liệu cho " + product.name()
          + " lúc này, nên chưa thể xác nhận " + requested + " phần. Bạn thử lại sau nhé.", List.of(product), List.of());
    }
  }

  /** Một hành động THẬT mà trợ lý đã thực hiện thay khách — frontend đọc actions này để thực thi
   * trên giao diện (vd gọi CartContext.addItem thật) chứ ai-service không tự có giỏ hàng. */
  public record CartAction(String type, Long productId, String productName, int quantity) {}

  public record ChatOutcome(String reply, List<ProductInfo> suggestions, List<CartAction> actions) {}

  public Recommendation recommend(String query) {
    String text = query == null ? "" : query.toLowerCase(Locale.ROOT);
    boolean wantsCoffee = text.contains("cà phê") || text.contains("cafe") || text.contains("coffee");
    boolean wantsTea = text.contains("trà") || text.contains("tea");
    boolean wantsMilkTea = text.contains("trà sữa") || text.contains("milk tea") || text.contains("boba");
    boolean wantsPastry = text.contains("bánh") || text.contains("croissant") || text.contains("flan") || text.contains("ăn nhẹ");
    boolean wantsSweet = text.contains("ngọt") || text.contains("béo") || text.contains("ngậy");
    boolean wantsEnergy = text.contains("tỉnh táo") || text.contains("tỉnh") || text.contains("deadline")
        || text.contains("mệt") || text.contains("buồn ngủ");
    List<ProductInfo> allProducts = catalog.allProducts();
    List<ProductInfo> available = allProducts.stream().filter(ProductInfo::available).toList();
    List<String> queryTokens = Arrays.stream(text.split("[\\s,]+"))
        .filter(token -> token.length() > 1).toList();
    ProductInfo unavailableMatch = allProducts.stream()
        .filter(product -> !product.available())
        .filter(product -> matchScore(product, queryTokens) >= 2)
        .max(Comparator.comparingInt(product -> matchScore(product, queryTokens)))
        .orElse(null);
    if (unavailableMatch != null) {
      return new Recommendation(List.of(), unavailableMatch.name()
          + " hiện tạm hết hàng do quán đang thiếu nguyên liệu. Bạn muốn mình gợi ý một món khác đang sẵn sàng không?");
    }

    List<ProductInfo> candidates = available.stream()
        // "Tôi muốn chút cafe" phải chỉ nhận gợi ý thuộc cà phê, không lẫn bánh vì rẻ hơn.
        .filter(p -> !wantsCoffee || isCoffee(p))
        .filter(p -> !wantsTea || categoryIs(p, "trà") || categoryIs(p, "trà sữa"))
        .filter(p -> !wantsMilkTea || categoryIs(p, "trà sữa"))
        // Danh mục thật là "Bánh & Ăn nhẹ", nên không thể so khớp bằng equals("bánh").
        .filter(p -> !wantsPastry || isPastry(p))
        // Trợ lý này mặc định tư vấn đồ uống. Khi khách chỉ nói "muốn ngọt" hoặc mô tả
        // khẩu vị mà không hề nhắc bánh/ăn nhẹ, không được đẩy bánh lên trước chỉ vì giá rẻ.
        // Bánh chỉ được gợi ý khi khách thể hiện rõ ý định ăn bánh hoặc đồ ăn nhẹ.
        .filter(p -> wantsPastry || !isPastry(p))
        .filter(p -> !wantsEnergy || isCoffee(p))
        .filter(p -> !text.contains("không cà phê") || !categoryIs(p, "cà phê"))
        // Đồ uống cà phê vẫn có thể pha ít ngọt/không đường qua lựa chọn đường ở giao diện.
        // Trước đây điều kiện này loại TOÀN BỘ cà phê, nên câu như "cà phê ít ngọt"
        // tạo hai tiêu chí mâu thuẫn và chatbot kết luận sai là quán không có món nào.
        .filter(p -> !(text.contains("ít ngọt") || text.contains("không đường"))
            || wantsCoffee || categoryIs(p, "trà") || categoryIs(p, "matcha") || categoryIs(p, "nước ép"))
        .filter(p -> !text.contains("sinh tố") || categoryIs(p, "sinh tố"))
        .filter(p -> !text.contains("matcha") || categoryIs(p, "matcha"))
        .filter(p -> !text.contains("trà sữa") || categoryIs(p, "trà sữa"))
        .filter(p -> !(text.contains("bánh") || text.contains("ăn nhẹ")) || categoryIs(p, "bánh") || categoryIs(p, "đồ ăn nhẹ"))
        .toList();

    BigDecimal maxPrice = extractPrice(text);
    if (maxPrice != null) {
      candidates = candidates.stream().filter(p -> p.basePrice().compareTo(maxPrice) <= 0).toList();
    }

    // Không được nới bộ lọc cà phê thành toàn menu: đó là nguyên nhân hỏi cà phê nhưng
    // lại nhận bánh ngọt trong gợi ý. Với các tiêu chí khác, fallback toàn menu vẫn hợp lý.
    if (candidates.isEmpty() && !wantsCoffee && !wantsPastry && !wantsEnergy) candidates = available;
    List<ProductInfo> top = candidates.stream()
        // Khi khách nói rõ muốn vị ngọt/béo, ưu tiên đúng nhóm đồ uống đó trước,
        // sau đó mới xét giá; không biến "món rẻ nhất" thành lời khuyên mặc định.
        .sorted(Comparator.comparing((ProductInfo p) -> wantsSweet && isSweetDrink(p) ? 0 : 1)
            .thenComparing(ProductInfo::basePrice))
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

  /** Điểm vào chính của trợ lý chat — user null nếu khách chưa đăng nhập (vẫn trả lời được, chỉ
   * riêng check_loyalty_points là cần đăng nhập). */
  public ChatOutcome chat(String message, List<ChatTurn> history, DashboardResponse dashboard, CurrentUser user, String locale) {
    boolean english = "en".equalsIgnoreCase(locale);
    List<ChatTurn> safeHistory = history == null ? List.of() : history.stream().limit(8).toList();
    if (isOutsideCafeScope(message)) {
      return new ChatOutcome(
          english
              ? "I am Năm Tháng Coffee's menu assistant, so I cannot help with that request. I can help you choose from the menu, place an order, book a table or check offers."
              : "Ôi, mình chỉ là trợ lý nhỏ của Năm Tháng Coffee thôi nên chưa thể viết code được. Nhưng nếu bạn đang cần một ly tỉnh táo để code tiếp, mình có thể gợi ý món phù hợp nhé — hoặc hỗ trợ thực đơn, đặt bàn, đơn hàng và ưu đãi.",
          List.of(), List.of());
    }
    ChatOutcome bulkOutcome = english ? null : bulkAvailabilityFromContext(message, safeHistory);
    if (bulkOutcome != null) return bulkOutcome;
    ChatOutcome productOutcome = english ? null : productDetailsFromExactName(message);
    if (productOutcome != null) return productOutcome;
    List<SearchResult> retrieved = List.of();
    try {
      float[] queryEmbedding = embeddings.embedQuery(message);
      retrieved = chunks.searchSimilar(queryEmbedding, retrievalTopK);
    } catch (Exception ignored) {
      // knowledge_chunks có thể rỗng lúc mới khởi động (chưa kịp đồng bộ lần đầu) -> vẫn thử LLM
      // (agentic chat không PHỤ THUỘC vào retrieval — chỉ dùng làm ngữ cảnh nền tham khảo thêm).
    }

    if (llm.isConfigured()) {
      ChatOutcome outcome = runAgenticChat(message, safeHistory, dashboard, user, retrieved, english);
      if (outcome != null) return outcome;
    }

    String reply = ruleBasedReply(message, dashboard, english);
    List<ProductInfo> suggestions = isInfoOnlyQuestion(message) ? List.of() : recommend(message).suggestions();
    return new ChatOutcome(reply, suggestions, List.of());
  }

  /**
   * Vòng lặp function-calling thật với Gemini: gửi tin nhắn + danh sách tools (functionDeclarations),
   * nếu model trả về functionCall thì THỰC THI tool bằng dữ liệu thật (catalog/loyalty-service),
   * gửi kết quả lại (functionResponse) rồi gọi tiếp — lặp tối đa MAX_TOOL_ROUNDS lượt gọi API để
   * chặn trần độ trễ (frontend timeout 45s). Trả về null nếu LLM lỗi hoàn toàn hoặc không có nội
   * dung nào dùng được — khi đó chat() sẽ tự rơi xuống ruleBasedReply().
   *
   * Định dạng hội thoại Gemini khác Anthropic: mỗi lượt là {"role": "user"|"model", "parts": [...]},
   * "parts" là mảng {"text": "..."} và/hoặc {"functionCall": {"name","args"}} (lượt model) hoặc
   * {"functionResponse": {"name","response"}} (lượt user trả kết quả tool) — không có "tool_use_id"
   * như Anthropic, khớp theo tên tool trong cùng lượt là đủ vì Gemini không cho gọi trùng tên tool
   * 2 lần trong 1 lượt.
   */
  private ChatOutcome runAgenticChat(String message, List<ChatTurn> history, DashboardResponse dashboard, CurrentUser user, List<SearchResult> retrieved, boolean english) {
    List<Map<String, Object>> contents = new ArrayList<>();
    for (ChatTurn turn : history) {
      String role = "ai".equalsIgnoreCase(turn.role()) ? "model" : "user";
      String text = turn.text() == null ? "" : turn.text().trim();
      if (!text.isBlank()) contents.add(Map.of("role", role, "parts", List.of(Map.of("text", text))));
    }
    contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", message == null ? "" : message))));

    List<ProductInfo> suggestions = new ArrayList<>();
    List<CartAction> actions = new ArrayList<>();
    String systemPrompt = buildAgentSystemPrompt(retrieved, dashboard, user, english);
    List<Map<String, Object>> tools = buildTools();

    for (int call = 1; call <= MAX_TOOL_ROUNDS; call++) {
      JsonNode resp = llm.call(systemPrompt, contents, tools);
      if (resp == null) return null;
      JsonNode candidate = resp.path("candidates").path(0);
      JsonNode partsArr = candidate.path("content").path("parts");

      StringBuilder text = new StringBuilder();
      List<Map<String, Object>> modelParts = new ArrayList<>();
      List<Map<String, Object>> functionResponseParts = new ArrayList<>();

      if (partsArr.isArray()) {
        for (JsonNode part : partsArr) {
          // FIX (lỗi 400 "missing thought_signature"): các model Gemini 3.x có "thinking" bắt
          // buộc phải nhận lại đúng "thoughtSignature" (metadata riêng của lượt suy luận đó,
          // nằm CÙNG CẤP với functionCall/text trong 1 part, không phải bên trong functionCall)
          // ở lượt gọi tiếp theo khi echo lại phần model đã trả lời — thiếu nó Gemini từ chối
          // thẳng request với lỗi 400 ngay từ function call ĐẦU TIÊN, khiến toàn bộ tool-calling
          // luôn thất bại và rơi về ruleBasedReply() dù key/model đều đúng. Chỉ cần đọc & gắn lại
          // y nguyên chuỗi này, không cần hiểu nội dung bên trong nó.
          String thoughtSignature = part.has("thoughtSignature") ? part.path("thoughtSignature").asText(null) : null;
          if (part.has("text")) {
            String t = part.path("text").asText("");
            text.append(t);
            Map<String, Object> textPart = new LinkedHashMap<>();
            textPart.put("text", t);
            if (thoughtSignature != null) textPart.put("thoughtSignature", thoughtSignature);
            modelParts.add(textPart);
          } else if (part.has("functionCall")) {
            JsonNode fc = part.path("functionCall");
            String toolName = fc.path("name").asText("");
            Map<String, Object> input = mapper.convertValue(fc.path("args"), new TypeReference<Map<String, Object>>() {});
            if (input == null) input = Map.of();
            Map<String, Object> functionCallPart = new LinkedHashMap<>();
            functionCallPart.put("functionCall", Map.of("name", toolName, "args", input));
            if (thoughtSignature != null) functionCallPart.put("thoughtSignature", thoughtSignature);
            modelParts.add(functionCallPart);
            String resultText = executeTool(toolName, input, user, suggestions, actions);
            functionResponseParts.add(Map.of("functionResponse", Map.of("name", toolName, "response", Map.of("result", resultText))));
          }
        }
      }

      if (functionResponseParts.isEmpty() || call == MAX_TOOL_ROUNDS) {
        String finalText = text.toString().trim();
        if (finalText.isEmpty()) {
          if (functionResponseParts.isEmpty()) return null;
          // Model dùng hết lượt gọi tool cho phép mà chưa kịp trả lời bằng chữ — vẫn có dữ liệu
          // thật (suggestions/actions) để hiện cho khách, kèm 1 câu trả lời trung tính.
          finalText = english ? "I have checked the live information. Please see the details below." : "Mình đã kiểm tra thông tin thật từ hệ thống, bạn xem chi tiết bên dưới nhé.";
        }
        // Ưu tiên thẻ sản phẩm đúng với tên món mà model vừa trả lời. Trước đây chỉ bổ sung
        // khi suggestions rỗng: một lần search_menu rộng có thể đã thêm bánh, sau đó model
        // nói về trà sữa nhưng UI vẫn hiện những thẻ bánh không liên quan.
        List<ProductInfo> namedInReply = suggestionsFromText(finalText);
        if (!namedInReply.isEmpty()) {
          List<ProductInfo> merged = new ArrayList<>(namedInReply);
          merged.addAll(suggestions);
          suggestions = merged;
        }
        // Model có thể gọi search_menu với từ khoá rất rộng rồi trả lời cụ thể về "bánh".
        // Thẻ sản phẩm phải khớp cả câu hỏi lẫn câu trả lời cuối, không được lẫn cà phê.
        // Chỉ dùng Ý ĐỊNH của khách để lọc thẻ. Không dùng finalText vì model có thể tự nhắc
        // thêm "bánh flan" trong câu trả lời cho yêu cầu đồ uống, rồi làm UI hiện toàn bánh.
        return new ChatOutcome(finalText, capSuggestions(suggestions, message), actions);
      }

      contents.add(Map.of("role", "model", "parts", modelParts));
      contents.add(Map.of("role", "user", "parts", functionResponseParts));
    }
    return null;
  }

  private List<ProductInfo> capSuggestions(List<ProductInfo> suggestions, String context) {
    String text = context == null ? "" : context.toLowerCase(Locale.ROOT);
    boolean asksPastry = text.contains("bánh") || text.contains("croissant") || text.contains("flan")
        || text.contains("kẹo") || text.contains("ăn vặt");
    boolean asksCoffee = text.contains("cà phê") || text.contains("cafe") || text.contains("coffee")
        || text.contains("tỉnh táo") || text.contains("deadline") || text.contains("buồn ngủ");

    List<ProductInfo> filtered = suggestions.stream().distinct()
        .filter(p -> !asksPastry || isPastry(p))
        // Với câu hỏi chung về vị ngọt/khẩu vị, chatbot là trợ lý chọn ĐỒ UỐNG;
        // chỉ hiện bánh khi khách nói rõ muốn bánh hoặc món ăn nhẹ.
        .filter(p -> asksPastry || !isPastry(p))
        .filter(p -> !asksCoffee || isCoffee(p))
        .limit(MAX_SUGGESTIONS)
        .toList();

    // Không thay bằng toàn bộ menu khi đã có ý định rõ ràng. Nếu quán không bán loại món
    // đó, UI không hiện thẻ sai loại; câu trả lời của trợ lý mới là nơi giải thích cho khách.
    return filtered;
  }

  private String executeTool(String name, Map<String, Object> input, CurrentUser user,
      List<ProductInfo> suggestions, List<CartAction> actions) {
    try {
      return switch (name) {
        case "search_menu" -> toolSearchMenu(input, suggestions);
        case "compare_menu_items" -> toolCompareMenuItems(input, suggestions);
        case "check_discount_code" -> toolCheckDiscountCode(input);
        case "check_loyalty_points" -> toolCheckLoyaltyPoints(user);
        case "add_to_cart" -> toolAddToCart(input, actions);
        default -> "Không hỗ trợ công cụ này.";
      };
    } catch (Exception e) {
      return "Không thể lấy dữ liệu lúc này (hệ thống có thể đang tạm gián đoạn) — hãy báo khách thử lại sau, đừng tự bịa số liệu.";
    }
  }

  private String toolSearchMenu(Map<String, Object> input, List<ProductInfo> suggestions) {
    String query = String.valueOf(input.getOrDefault("query", ""));
    BigDecimal maxPrice = asBigDecimal(input.get("maxPrice"));
    List<String> tokens = Arrays.stream(query.toLowerCase(Locale.ROOT).split("[\\s,]+"))
        .filter(t -> t.length() > 1).toList();

    List<ProductInfo> allProducts = catalog.allProducts().stream()
        .filter(p -> maxPrice == null || p.basePrice().compareTo(maxPrice) <= 0)
        .toList();
    List<ProductInfo> available = allProducts.stream().filter(ProductInfo::available).toList();

    // Khớp theo số từ khoá trùng (tên/mô tả/danh mục), món khớp nhiều hơn xếp trước; nếu không
    // từ khoá nào khớp món nào (hoặc khách không cho từ khoá cụ thể) thì vẫn trả về danh sách đang
    // phục vụ (sắp theo giá) thay vì rỗng, để model luôn có dữ liệu thật để chọn/gợi ý tiếp.
    List<ProductInfo> matched = allProducts.stream()
        .filter(p -> matchScore(p, tokens) > 0)
        .sorted(Comparator.comparingInt((ProductInfo p) -> -matchScore(p, tokens)).thenComparing(ProductInfo::basePrice))
        .toList();

    List<ProductInfo> top = (matched.isEmpty() ? available.stream().sorted(Comparator.comparing(ProductInfo::basePrice)).toList() : matched)
        .stream().limit(8).toList();

    // Món tạm hết vẫn phải gửi cho model biết để trả lời đúng, nhưng không được hiện thẻ
    // "thêm vào giỏ" cho khách vì khách không thể đặt nó lúc này.
    addSuggestions(suggestions, top.stream().filter(ProductInfo::available).toList());

    if (top.isEmpty()) return "Không có món nào khớp và menu hiện cũng không có món nào đang phục vụ.";
    StringBuilder sb = new StringBuilder("Món thật trong menu, mỗi dòng là: id | tên | giá | danh mục | tình trạng | mô tả:\n");
    for (ProductInfo p : top) {
      sb.append(p.id()).append(" | ").append(p.name()).append(" | ").append(formatVnd(p.basePrice())).append(" | ")
          .append(p.category() != null ? p.category().name() : "").append(" | ")
          .append(p.available() ? "đang phục vụ" : "TẠM HẾT HÀNG").append(" | ")
          .append(p.description() == null ? "" : p.description()).append("\n");
    }
    return sb.toString();
  }

  private String toolCompareMenuItems(Map<String, Object> input, List<ProductInfo> suggestions) {
    List<String> names = new ArrayList<>();
    Object namesRaw = input.get("names");
    if (namesRaw instanceof List<?> list) {
      for (Object o : list) if (o != null) names.add(String.valueOf(o));
    }
    if (names.isEmpty()) return "Không có tên món nào để so sánh — hãy hỏi lại khách muốn so sánh món nào.";

    List<ProductInfo> all = catalog.allProducts();
    StringBuilder sb = new StringBuilder("Dữ liệu thật để so sánh, mỗi dòng: tên | giá | danh mục | mô tả | tình trạng:\n");
    int found = 0;
    List<ProductInfo> matched = new ArrayList<>();
    for (String name : names.stream().limit(4).toList()) {
      ProductInfo match = findBestMatch(all, name);
      if (match == null) {
        sb.append("- Không tìm thấy món \"").append(name).append("\" trong menu.\n");
        continue;
      }
      found++;
      matched.add(match);
      sb.append(match.name()).append(" | ").append(formatVnd(match.basePrice())).append(" | ")
          .append(match.category() != null ? match.category().name() : "").append(" | ")
          .append(match.description() == null ? "" : match.description()).append(" | ")
          .append(match.available() ? "còn phục vụ" : "tạm hết hàng").append("\n");
    }
    addSuggestions(suggestions, matched.stream().filter(ProductInfo::available).toList());
    if (found == 0) return sb.append("Không tìm thấy món nào trong số khách hỏi — báo khách kiểm tra lại tên món.").toString();
    return sb.toString();
  }

  private String toolCheckDiscountCode(Map<String, Object> input) {
    String code = input.get("code") == null ? "" : String.valueOf(input.get("code")).trim();
    List<PromotionInfo> promos = catalog.activePromotions();
    Instant now = Instant.now();
    List<PromotionInfo> valid = promos.stream().filter(p -> p.expiresAt() == null || p.expiresAt().isAfter(now)).toList();

    if (!code.isBlank()) {
      Optional<PromotionInfo> match = valid.stream().filter(p -> p.code() != null && p.code().equalsIgnoreCase(code)).findFirst();
      if (match.isEmpty()) return "Mã \"" + code + "\" không tồn tại hoặc đã hết hạn — báo thật với khách, đừng bịa điều kiện cho mã này.";
      PromotionInfo p = match.get();
      StringBuilder sb = new StringBuilder("Mã ").append(p.code()).append(": ").append(p.description())
          .append(" — loại ").append(p.type()).append(", giá trị ").append(p.value());
      if (p.minOrderTotal() != null && p.minOrderTotal().compareTo(BigDecimal.ZERO) > 0) {
        sb.append(", áp dụng cho đơn từ ").append(formatVnd(p.minOrderTotal()));
      }
      if (p.expiresAt() != null) sb.append(", hết hạn lúc ").append(p.expiresAt());
      return sb.toString();
    }

    if (valid.isEmpty()) return "Hiện quán chưa có mã khuyến mãi nào đang hoạt động — báo thật với khách, đừng bịa mã.";
    StringBuilder sb = new StringBuilder("Các mã khuyến mãi thật đang hoạt động, mỗi dòng: mã | mô tả | loại | giá trị:\n");
    for (PromotionInfo p : valid) {
      sb.append(p.code()).append(" | ").append(p.description()).append(" | ").append(p.type()).append(" | ").append(p.value()).append("\n");
    }
    return sb.toString();
  }

  private String toolCheckLoyaltyPoints(CurrentUser user) {
    if (user == null || user.id() == null) {
      return "Khách chưa đăng nhập nên không tra được điểm — mời khách đăng nhập tài khoản Năm Tháng rồi hỏi lại.";
    }
    try {
      int points = loyaltyClient.balanceOf(user.id());
      return "Khách hiện có " + points + " điểm tích luỹ Năm Tháng. Khách có thể xem chi tiết đổi ưu đãi trong mục \"Điểm Năm Tháng\".";
    } catch (Exception e) {
      return "Không thể kết nối tới hệ thống điểm tích luỹ lúc này (có thể đang tạm gián đoạn) — báo khách thử lại sau hoặc xem trực tiếp trong mục Điểm Năm Tháng trên web, đừng tự đoán số điểm.";
    }
  }

  private String toolAddToCart(Map<String, Object> input, List<CartAction> actions) {
    Long productId = asLong(input.get("productId"));
    if (productId == null) {
      return "Thiếu id món hợp lệ — hãy gọi search_menu trước để lấy đúng id món thật rồi mới thêm giỏ hàng.";
    }
    int quantity = 1;
    Long qty = asLong(input.get("quantity"));
    if (qty != null) quantity = (int) Math.max(1, Math.min(qty, 20));

    ProductInfo product = catalog.allProducts().stream().filter(p -> p.id().equals(productId)).findFirst().orElse(null);
    if (product == null || !product.available()) {
      return "Không tìm thấy món có id " + productId + " đang phục vụ — đừng thêm vào giỏ hàng, báo thật với khách là món này hiện không có.";
    }
    actions.add(new CartAction("ADD_TO_CART", product.id(), product.name(), quantity));
    return "Đã thêm " + quantity + " " + product.name() + " (size mặc định) vào giỏ hàng thật của khách trên web — khách có thể mở giỏ hàng để đổi size/topping nếu muốn.";
  }

  // Tìm những món trong thực đơn được nhắc đúng tên trong một đoạn văn tự do (câu trả lời
  // cuối của model). Chỉ khớp theo tên món còn phục vụ, so khớp không phân biệt hoa/thường —
  // đủ dùng để bù thẻ sản phẩm, không cần NLP phức tạp.
  private List<ProductInfo> suggestionsFromText(String text) {
    if (text == null || text.isBlank()) return List.of();
    String haystack = text.toLowerCase(Locale.ROOT);
    List<ProductInfo> found = new ArrayList<>();
    for (ProductInfo p : catalog.allProducts()) {
      if (!p.available()) continue;
      if (found.size() >= MAX_SUGGESTIONS) break;
      if (haystack.contains(p.name().toLowerCase(Locale.ROOT))) found.add(p);
    }
    return found;
  }

  private void addSuggestions(List<ProductInfo> suggestions, List<ProductInfo> candidates) {
    for (ProductInfo p : candidates) {
      if (suggestions.size() >= MAX_SUGGESTIONS) return;
      if (!suggestions.contains(p)) suggestions.add(p);
    }
  }

  private int matchScore(ProductInfo p, List<String> tokens) {
    if (tokens.isEmpty()) return 0;
    String haystack = (p.name() + " " + (p.description() == null ? "" : p.description()) + " "
        + (p.category() != null && p.category().name() != null ? p.category().name() : "")).toLowerCase(Locale.ROOT);
    int score = 0;
    for (String t : tokens) if (haystack.contains(t)) score++;
    return score;
  }

  private ProductInfo findBestMatch(List<ProductInfo> products, String name) {
    String q = name.toLowerCase(Locale.ROOT).trim();
    return products.stream().filter(p -> p.name().toLowerCase(Locale.ROOT).equals(q)).findFirst()
        .or(() -> products.stream()
            .filter(p -> p.name().toLowerCase(Locale.ROOT).contains(q) || q.contains(p.name().toLowerCase(Locale.ROOT)))
            .findFirst())
        .orElse(null);
  }

  private BigDecimal asBigDecimal(Object raw) {
    if (raw instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
    if (raw instanceof String s && !s.isBlank()) {
      try {
        return new BigDecimal(s.trim());
      } catch (NumberFormatException ignored) {
        return null;
      }
    }
    return null;
  }

  private Long asLong(Object raw) {
    if (raw instanceof Number n) return n.longValue();
    if (raw instanceof String s && !s.isBlank()) {
      try {
        return Long.parseLong(s.trim());
      } catch (NumberFormatException ignored) {
        return null;
      }
    }
    return null;
  }

  private boolean isInfoOnlyQuestion(String message) {
    String text = message == null ? "" : message.toLowerCase(Locale.ROOT);
    return text.contains("giờ mở cửa") || text.contains("mấy giờ") || text.contains("địa chỉ")
        || text.contains("ở đâu") || text.contains("wifi");
  }

  /** Chặn các yêu cầu không liên quan đến quán trước khi gọi model để câu trả lời luôn lịch sự,
   * đúng phạm vi và không tốn quota AI. */
  private boolean isOutsideCafeScope(String message) {
    String text = message == null ? "" : message.toLowerCase(Locale.ROOT);
    return text.contains("javascript") || text.contains("java code") || text.contains("viết code")
        || text.contains("lập trình") || text.contains("python") || text.contains("html")
        || text.contains("css") || text.contains("debug") || text.contains("code cho tôi");
  }

  /** Bộ trả lời quy tắc — dùng khi chưa cấu hình GEMINI_API_KEY hoặc gọi LLM lỗi hoàn toàn, giữ hành vi đúng như bản gốc để không bao giờ "không trả lời được". */
  private String ruleBasedReply(String message, DashboardResponse dashboard, boolean english) {
    String text = message == null ? "" : message.toLowerCase(Locale.ROOT);

    if (english) {
      if (text.contains("opening") || text.contains("open") || text.contains("hours")) {
        return "Năm Tháng is open daily from 7:00 to 22:00.";
      }
      if (text.contains("address") || text.contains("where") || text.contains("location")) {
        return "You can find Năm Tháng's current address and directions in the Contact section.";
      }
      if (text.contains("wifi")) return "Free Wi-Fi is available for guests at the café.";
      if (text.contains("best seller") || text.contains("popular") || text.contains("hot")) {
        return dashboard != null && !dashboard.topProducts().isEmpty()
            ? "Here are the drinks guests have ordered most recently. You can open a card below to see the details."
            : "There is not enough completed-order data to rank the most popular items yet.";
      }
      if (text.contains("menu") || text.contains("what do you have") || text.contains("what's available")) {
        return "The menu includes coffee, tea, milk tea, matcha, juice, smoothies and light bites. What flavour or budget are you looking for?";
      }
      return "Here are a few options currently available. Open a card to see the details or add it to your cart.";
    }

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

  /** System prompt cho chế độ agentic (tool-calling) — mô tả vai trò, giọng văn, và BẮT BUỘC dùng
   * tool thay vì tự bịa dữ liệu. Ngữ cảnh RAG (retrieved) chỉ là thông tin NỀN tham khảo thêm
   * (chính sách, câu chuyện thương hiệu...), không thay thế cho việc tra cứu tool khi cần số liệu
   * chính xác (món/giá/mã giảm giá/điểm). */
  private String buildAgentSystemPrompt(List<SearchResult> retrieved, DashboardResponse dashboard, CurrentUser user, boolean english) {
    StringBuilder sb = new StringBuilder();
    sb.append("Bạn là trợ lý AI của quán cà phê Năm Tháng, trò chuyện trực tiếp với khách trên website. ")
        .append(english
            ? "Reply only in natural English, even though menu data and tool results may be in Vietnamese. Keep answers concise (2-4 sentences), friendly and do not use markdown or bullet points.\n\n"
            : "Trả lời ngắn gọn (2-4 câu), thân thiện, tự nhiên như người thật, bằng tiếng Việt, không dùng markdown hay gạch đầu dòng.\n\n")
        .append("Bạn có các công cụ (tools) để lấy DỮ LIỆU THẬT từ hệ thống của quán — LUÔN dùng tool thay vì tự đoán khi khách hỏi về: ")
        .append("món ăn/thức uống cụ thể hoặc xin gợi ý (search_menu), so sánh giữa các món (compare_menu_items), ")
        .append("mã giảm giá/khuyến mãi (check_discount_code), điểm tích luỹ của khách (check_loyalty_points), ")
        .append("hoặc khi khách muốn thêm món vào giỏ hàng ngay trong lúc trò chuyện (add_to_cart). ")
        .append("TUYỆT ĐỐI không tự bịa tên món, giá, mã giảm giá hay số điểm — nếu tool báo không tìm thấy thì nói thật là không có, đừng đoán. ")
        .append("Nếu tool ghi TẠM HẾT HÀNG thì nói rõ món có trong menu nhưng đang tạm hết do thiếu nguyên liệu; không nói quán không có món đó, và không gợi ý/thêm món tạm hết vào giỏ.\n\n")
        .append("Khi khách chỉ mô tả khẩu vị như 'muốn ngọt', 'ít ngọt' hoặc 'dễ uống' mà không nhắc bánh/ăn nhẹ, hãy ưu tiên đồ uống và không ghép thêm bánh. Chỉ gợi ý bánh khi khách hỏi rõ bánh, tráng miệng, ăn nhẹ hoặc xin combo.\n\n")
        .append("Chỉ gọi add_to_cart khi khách đã nói rõ muốn thêm/đặt một món CỤ THỂ (đã biết đúng id thật qua search_menu trước đó), ")
        .append("không tự ý thêm khi khách còn đang phân vân hoặc chỉ hỏi thăm chung chung. Sau khi thêm, xác nhận ngắn gọn với khách rồi thôi, không lặp lại toàn bộ thông tin món.\n\n");

    if (user != null && user.id() != null) {
      sb.append("Khách đang trò chuyện ĐÃ đăng nhập nên dùng check_loyalty_points và add_to_cart bình thường.\n\n");
    } else {
      sb.append("Khách đang trò chuyện CHƯA đăng nhập — vẫn xem menu/so sánh/mã giảm giá và thêm giỏ hàng bình thường được, ")
          .append("nhưng nếu khách hỏi điểm tích luỹ thì mời khách đăng nhập trước.\n\n");
    }

    StringBuilder context = new StringBuilder();
    for (SearchResult r : retrieved) context.append("- ").append(r.content()).append("\n");
    if (!context.isEmpty()) {
      sb.append("Thông tin nền tham khảo thêm (KHÔNG phải danh sách món đầy đủ hay chính xác về giá — chỉ dùng tool để tra món/giá/mã/điểm chính xác):\n")
          .append(context).append("\n");
    }

    if (dashboard != null && !dashboard.topProducts().isEmpty()) {
      sb.append("Món bán chạy gần đây: ")
          .append(String.join(", ", dashboard.topProducts().stream().map(ProductRank::productName).toList()))
          .append(".\n");
    }
    return sb.toString();
  }

  /** Định dạng tool của Gemini khác Anthropic: bọc trong "functionDeclarations", và kiểu dữ liệu
   * trong "parameters" viết HOA (OBJECT/STRING/NUMBER/INTEGER/ARRAY) thay vì chữ thường như
   * JSON Schema thường thấy — nội dung mô tả từng tool giữ nguyên. */
  private List<Map<String, Object>> buildTools() {
    return List.of(Map.of("functionDeclarations", List.of(
        Map.of(
            "name", "search_menu",
            "description", "Tìm món trong thực đơn THẬT của quán theo mô tả tự do của khách (tên món, khẩu vị, danh mục, mức giá...). Luôn dùng tool này khi khách hỏi về món cụ thể, xin gợi ý, hỏi giá, hoặc hỏi \"có món gì\" — không tự bịa tên món hay giá.",
            "parameters", Map.of(
                "type", "OBJECT",
                "properties", Map.of(
                    "query", Map.of("type", "STRING", "description", "Từ khoá tìm kiếm bằng tiếng Việt: tên món, khẩu vị, hoặc danh mục (vd: 'trà đào', 'ít ngọt', 'cà phê', 'bánh ngọt')"),
                    "maxPrice", Map.of("type", "NUMBER", "description", "Giá tối đa tính bằng VNĐ, bỏ trống nếu khách không giới hạn giá")),
                "required", List.of("query"))),
        Map.of(
            "name", "compare_menu_items",
            "description", "Lấy dữ liệu THẬT (giá, mô tả, danh mục, còn phục vụ hay không) của 2-4 món cụ thể để so sánh chính xác cho khách — dùng khi khách hỏi so sánh giữa các món.",
            "parameters", Map.of(
                "type", "OBJECT",
                "properties", Map.of(
                    "names", Map.of("type", "ARRAY", "items", Map.of("type", "STRING"), "description", "Tên các món cần so sánh, tối đa 4 món")),
                "required", List.of("names"))),
        Map.of(
            "name", "check_discount_code",
            "description", "Kiểm tra mã giảm giá còn hiệu lực không, điều kiện áp dụng và mức giảm — dùng khi khách hỏi về một mã cụ thể hoặc hỏi quán có khuyến mãi gì.",
            "parameters", Map.of(
                "type", "OBJECT",
                "properties", Map.of(
                    "code", Map.of("type", "STRING", "description", "Mã giảm giá khách nhắc tới; để trống nếu khách chỉ hỏi chung quán có khuyến mãi gì")))),
        Map.of(
            "name", "check_loyalty_points",
            "description", "Tra điểm thành viên Năm Tháng hiện tại của khách đang trò chuyện. Chỉ dùng được khi khách đã đăng nhập.",
            "parameters", Map.of("type", "OBJECT", "properties", Map.of())),
        Map.of(
            "name", "add_to_cart",
            "description", "Thêm một món CÓ THẬT trong thực đơn (đã xác định đúng id qua search_menu) vào giỏ hàng của khách ngay trong lúc trò chuyện. Chỉ gọi khi khách đã nói rõ muốn thêm/đặt một món cụ thể.",
            "parameters", Map.of(
                "type", "OBJECT",
                "properties", Map.of(
                    "productId", Map.of("type", "INTEGER", "description", "id thật của món, lấy từ kết quả search_menu"),
                    "quantity", Map.of("type", "INTEGER", "description", "Số lượng muốn thêm, mặc định 1")),
                "required", List.of("productId"))))));
  }

  private boolean categoryIs(ProductInfo p, String name) {
    return p.category() != null && p.category().name() != null && p.category().name().equalsIgnoreCase(name);
  }

  private boolean isCoffee(ProductInfo p) {
    String category = p.category() == null || p.category().name() == null ? "" : p.category().name();
    String label = (p.name() + " " + category).toLowerCase(Locale.ROOT);
    return label.contains("cà phê") || label.contains("cafe") || label.contains("coffee");
  }

  private boolean isPastry(ProductInfo p) {
    String category = p.category() == null || p.category().name() == null ? "" : p.category().name();
    String label = (p.name() + " " + category).toLowerCase(Locale.ROOT);
    return label.contains("bánh") || label.contains("croissant") || label.contains("flan") || label.contains("ăn nhẹ");
  }

  private boolean isSweetDrink(ProductInfo p) {
    String category = p.category() == null || p.category().name() == null ? "" : p.category().name();
    String label = (p.name() + " " + (p.description() == null ? "" : p.description()) + " " + category)
        .toLowerCase(Locale.ROOT);
    return label.contains("trà sữa") || label.contains("matcha") || label.contains("chocolate")
        || label.contains("sinh tố") || label.contains("sữa") || label.contains("caramel");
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
