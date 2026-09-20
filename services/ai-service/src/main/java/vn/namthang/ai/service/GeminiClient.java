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
 * THAY THẾ AnthropicClient (dự án thực tế chỉ có GEMINI_API_KEY/GEMINI_MODEL trên Render, không
 * có ANTHROPIC_API_KEY — xem lại ảnh chụp Render env của chủ dự án): lớp vận chuyển HTTP/JSON
 * THUẦN cho Gemini "generateContent" REST API (Google Generative Language API), hỗ trợ
 * function calling (tools) + nhiều lượt hội thoại (contents) — toàn bộ logic nghiệp vụ (định
 * nghĩa tool, thực thi tool bằng dữ liệu thật, vòng lặp functionCall) do
 * RagService.runAgenticChat() điều phối, giống hệt kiến trúc cũ, chỉ khác định dạng JSON của
 * nhà cung cấp. Trả về JsonNode thô của phản hồi (hoặc null nếu chưa cấu hình/gọi lỗi/timeout)
 * để RagService tự đọc "candidates[0].content.parts" — không ép vào 1 kiểu dữ liệu cứng vì mỗi
 * phần tử "parts" có thể là {text} hoặc {functionCall}.
 */
@Component
public class GeminiClient {
  private final String apiKey;
  private final String model;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
  private final ObjectMapper mapper = new ObjectMapper();

  public GeminiClient(
      @Value("${gemini.api-key:}") String apiKey,
      @Value("${gemini.model:gemini-2.0-flash}") String model) {
    this.apiKey = apiKey;
    this.model = model;
  }

  public boolean isConfigured() {
    return apiKey != null && !apiKey.isBlank();
  }

  /**
   * Gọi 1 lượt Gemini generateContent API. contents là các lượt hội thoại đúng format Gemini:
   * mỗi phần tử {"role": "user"|"model", "parts": [...]}, "parts" gồm {"text": "..."} và/hoặc
   * {"functionCall": {...}} (lượt model)/{"functionResponse": {...}} (lượt user trả kết quả
   * tool) — xem RagService.runAgenticChat(). tools (nếu có) phải đúng format Gemini:
   * [{"functionDeclarations": [...]}]. Trả về null nếu chưa cấu hình GEMINI_API_KEY, lỗi mạng,
   * timeout, hoặc HTTP status khác 200 — RagService sẽ tự rơi xuống rule-based reply khi đó,
   * không bao giờ để khách "không được trả lời".
   */
  public JsonNode call(String systemPrompt, List<Map<String, Object>> contents, List<Map<String, Object>> tools) {
    if (!isConfigured()) return null;
    try {
      Map<String, Object> body = new LinkedHashMap<>();
      body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
      body.put("contents", contents);
      if (tools != null && !tools.isEmpty()) body.put("tools", tools);
      body.put("generationConfig", Map.of("maxOutputTokens", 1024));

      String url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
      HttpRequest request = HttpRequest.newBuilder()
          .uri(URI.create(url))
          .timeout(Duration.ofSeconds(20))
          .header("x-goog-api-key", apiKey)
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
