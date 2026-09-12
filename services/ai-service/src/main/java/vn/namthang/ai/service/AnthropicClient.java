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
import java.util.List;
import java.util.Map;

/** Port y hệt bản gốc (vn.namthang.service.AnthropicClient) — không đổi logic, chỉ đổi package. */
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

  /** Trả về null nếu chưa cấu hình, gọi lỗi, hoặc timeout — RagService sẽ tự rơi xuống rule-based khi đó. */
  public String ask(String systemPrompt, String userMessage) {
    if (!isConfigured()) return null;
    try {
      Map<String, Object> body = Map.of(
          "model", model,
          "max_tokens", 400,
          "system", systemPrompt,
          "messages", List.of(Map.of("role", "user", "content", userMessage == null ? "" : userMessage)));
      HttpRequest request = HttpRequest.newBuilder()
          .uri(URI.create("https://api.anthropic.com/v1/messages"))
          .timeout(Duration.ofSeconds(20))
          .header("x-api-key", apiKey)
          .header("anthropic-version", "2023-06-01")
          .header("content-type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
          .build();
      HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) return null;
      JsonNode root = mapper.readTree(response.body());
      JsonNode content = root.path("content");
      if (content.isArray() && content.size() > 0) {
        String text = content.get(0).path("text").asText(null);
        return (text == null || text.isBlank()) ? null : text;
      }
      return null;
    } catch (Exception e) {
      return null;
    }
  }
}
