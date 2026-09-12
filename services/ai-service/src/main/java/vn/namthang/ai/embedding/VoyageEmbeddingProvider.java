package vn.namthang.ai.embedding;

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

/**
 * Gọi Voyage AI embeddings API (https://docs.voyageai.com/) — model mặc định voyage-3-lite
 * (512 chiều, khớp cột "embedding vector(512)" trong schema.sql). Cần điền VOYAGE_API_KEY
 * (đăng ký miễn phí tại https://dash.voyageai.com) thì mới gọi được; chưa điền thì
 * EmbeddingService tự động rơi xuống LocalHashEmbeddingProvider — hệ thống vẫn chạy được
 * (RAG vẫn hoạt động, chỉ kém chính xác hơn embedding thật), không lỗi, không cần đổi code.
 */
@Component
public class VoyageEmbeddingProvider implements EmbeddingProvider {
  private static final int DIMENSION = 512;

  private final String apiKey;
  private final String model;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
  private final ObjectMapper mapper = new ObjectMapper();

  public VoyageEmbeddingProvider(
      @Value("${voyage.api-key:}") String apiKey,
      @Value("${voyage.model:voyage-3-lite}") String model) {
    this.apiKey = apiKey;
    this.model = model;
  }

  public boolean isConfigured() {
    return apiKey != null && !apiKey.isBlank();
  }

  @Override
  public int dimension() {
    return DIMENSION;
  }

  @Override
  public float[] embedDocument(String text) {
    return embed(text, "document");
  }

  @Override
  public float[] embedQuery(String text) {
    return embed(text, "query");
  }

  /** Trả về null nếu chưa cấu hình, gọi lỗi, hoặc timeout — EmbeddingService sẽ rơi xuống fallback khi đó. */
  private float[] embed(String text, String inputType) {
    if (!isConfigured()) return null;
    try {
      Map<String, Object> body = Map.of(
          "input", List.of(text == null ? "" : text),
          "model", model,
          "input_type", inputType);
      HttpRequest request = HttpRequest.newBuilder()
          .uri(URI.create("https://api.voyageai.com/v1/embeddings"))
          .timeout(Duration.ofSeconds(15))
          .header("Authorization", "Bearer " + apiKey)
          .header("content-type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
          .build();
      HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) return null;
      JsonNode root = mapper.readTree(response.body());
      JsonNode arr = root.path("data").path(0).path("embedding");
      if (!arr.isArray() || arr.size() != DIMENSION) return null;
      float[] vector = new float[DIMENSION];
      for (int i = 0; i < DIMENSION; i++) vector[i] = (float) arr.get(i).asDouble();
      return vector;
    } catch (Exception e) {
      return null;
    }
  }
}
