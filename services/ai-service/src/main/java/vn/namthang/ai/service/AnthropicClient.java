package vn.namthang.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * NÂNG CẤP (tool-calling thật): trước đây chỉ gọi Messages API kiểu 1 lượt hỏi-đáp (không có
 * "tools"), khiến RagService phải tự đoán ý khách bằng so khớp từ khoá cứng nhắc (hỏi lệch một
 * chút là sai). Nay client này là lớp vận chuyển HTTP/JSON THUẦN cho Anthropic Messages API,
 * hỗ trợ "tools" + nhiều lượt hội thoại (messages) — toàn bộ logic nghiệp vụ (định nghĩa tool,
 * thực thi tool bằng dữ liệu thật, vòng lặp tool_use) do RagService.runAgenticChat() điều phối.
 * Trả về JsonNode thô của phản hồi (hoặc null nếu chưa cấu hình/gọi lỗi/timeout) để RagService
 * tự đọc "stop_reason" và "content" — không ép vào 1 kiểu dữ liệu cứng vì các block content
 * (text/tool_use) có cấu trúc khác nhau.
 */
@Component
public class AnthropicClient {
  private final String apiKey;
  private final String model;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
  private final ObjectMapper mapper = new ObjectMapper();

  public AnthropicClient(
      @Value("${anthropic.api-key:}") String apiKey,
      @Value("${anthropic.model:claude-3-5-haiku-20241022}") String model) {
    this.apiKey = apiKey;
    this.model = model;
  }

  public boolean isConfigured() {
    return apiKey != null && !apiKey.isBlank();
  }

  /**
   * Gọi 1 lượt Messages API. messages là danh sách các lượt hội thoại (user/assistant), mỗi lượt
   * "content" có thể là chuỗi (tin nhắn thường) hoặc mảng block (text/tool_use/tool_result) — xem
   * RagService.runAgenticChat(). tools có thể null/rỗng nếu không cần cung cấp công cụ nào. Trả
   * về null nếu chưa cấu hình ANTHROPIC_API_KEY, lỗi mạng, timeout, hoặc HTTP status khác 200 —
   * RagService sẽ tự rơi xuống rule-based reply khi đó, không bao giờ để khách "không được trả lời".
   */
  public JsonNode call(String systemPrompt, List<Map<String, Object>> messages, List<Map<String, Object>> tools) {
    if (!isConfigured()) return null;
    try {
      Map<String, Object> body = new LinkedHashMap<>();
      body.put("model", model);
      body.put("max_tokens", 1024);
      body.put("system", systemPrompt);
      body.put("messages", messages);
      if (tools != null && !tools.isEmpty()) body.put("tools", tools);

      HttpRequest request = HttpRequest.newBuilder()
          .uri(URI.create("https://api.anthropic.com/v1/messages"))
          .timeout(Duration.ofSeconds(15))
          .header("x-api-key", apiKey)
          .header("anthropic-version", "2023-06-01")
          .header("content-type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
          .build();
      HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) return null;
      return mapper.readTree(response.body());
    } catch (Exception e) {
      return null;
    }
  }
}
