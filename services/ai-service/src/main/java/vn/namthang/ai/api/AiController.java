package vn.namthang.ai.api;

import vn.namthang.ai.api.dto.DashboardDtos.DashboardResponse;
import vn.namthang.ai.client.DashboardClient;
import vn.namthang.ai.service.RagService;
import vn.namthang.ai.service.RagService.Recommendation;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/** Tương đương bản gốc (vn.namthang.api.AiController) — path/quyền giữ nguyên, chat() nay chạy RAG thật (xem RagService). */
@RestController
@RequestMapping("/api/ai")
public class AiController {
  private final RagService ai;
  private final DashboardClient dashboardClient;

  public AiController(RagService ai, DashboardClient dashboardClient) {
    this.ai = ai;
    this.dashboardClient = dashboardClient;
  }

  public record ChatRequest(String message) {}
  public record ChatResponse(String reply) {}
  public record InsightResponse(String insight) {}

  @GetMapping("/recommendation")
  public Recommendation recommend(@RequestParam(defaultValue = "") String query) {
    return ai.recommend(query);
  }

  @PostMapping("/chat")
  public ChatResponse chat(@RequestBody ChatRequest body) {
    DashboardResponse dashboard = safeDashboard();
    return new ChatResponse(ai.chat(body.message(), dashboard));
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
