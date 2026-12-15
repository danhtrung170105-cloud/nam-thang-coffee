package vn.namthang.ai.api;

import vn.namthang.ai.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.ai.client.CatalogClient.ProductInfo;
import vn.namthang.ai.client.DashboardClient;
import vn.namthang.ai.security.CurrentUser;
import vn.namthang.ai.service.RagService;
import vn.namthang.ai.service.RagService.CartAction;
import vn.namthang.ai.service.RagService.ChatOutcome;
import vn.namthang.ai.service.RagService.Recommendation;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Tương đương bản gốc (vn.namthang.api.AiController) — path/quyền giữ nguyên. chat() nay trả về
 * thêm "actions" (hành động thật trợ lý đã thực hiện, vd thêm giỏ hàng) bên cạnh "suggestions"
 * (món gợi ý để hiện thẻ) — xem RagService.runAgenticChat() để biết toàn bộ luồng tool-calling. */
@RestController
@RequestMapping("/api/ai")
public class AiController {
  private final RagService ai;
  private final DashboardClient dashboardClient;

  public AiController(RagService ai, DashboardClient dashboardClient) {
    this.ai = ai;
    this.dashboardClient = dashboardClient;
  }

  public record ChatTurn(String role, String text) {}
  public record ChatRequest(String message, List<ChatTurn> history, String locale) {}
  /** suggestions: món cụ thể (id thật trong menu) kèm câu trả lời, để khách bấm thẳng từ khung
   * chat sang xem/đặt món. actions: hành động THẬT trợ lý đã thực hiện thay khách trong lúc trò
   * chuyện (hiện chỉ có ADD_TO_CART) — frontend đọc actions để thực thi trên CartContext thật,
   * vì giỏ hàng chỉ tồn tại phía trình duyệt. */
  public record ChatResponse(String reply, List<ProductInfo> suggestions, List<CartAction> actions) {}
  public record InsightResponse(String insight) {}

  @GetMapping("/recommendation")
  public Recommendation recommend(@RequestParam(defaultValue = "") String query) {
    return ai.recommend(query);
  }

  @PostMapping("/chat")
  public ChatResponse chat(@RequestBody ChatRequest body, @AuthenticationPrincipal CurrentUser principal) {
    DashboardResponse dashboard = safeDashboard();
    List<RagService.ChatTurn> history = body.history() == null ? List.of() : body.history().stream()
        .filter(turn -> turn != null && turn.text() != null && !turn.text().isBlank())
        .map(turn -> new RagService.ChatTurn(turn.role(), turn.text()))
        .toList();
    ChatOutcome outcome = ai.chat(body.message(), history, dashboard, principal, body.locale());
    return new ChatResponse(outcome.reply(), outcome.suggestions(), outcome.actions());
  }

  @GetMapping("/insight")
  @PreAuthorize("hasAnyRole('MANAGER','OWNER')")
  public InsightResponse insight() {
    return new InsightResponse(ai.managerInsight(dashboardClient.build(7)));
  }

  private DashboardResponse safeDashboard() {
    try {
      return dashboardClient.build(7);
    } catch (Exception e) {
      return null;
    }
  }
}
