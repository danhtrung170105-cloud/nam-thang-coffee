package vn.namthang.ai.embedding;

/**
 * Nguồn sinh vector embedding cho 1 đoạn text. "query" vs "document" tách riêng vì các mô
 * hình embedding hiện đại (Voyage, Cohere...) tối ưu khác nhau cho câu hỏi ngắn (query) và
 * đoạn tài liệu dài hơn được lưu trữ để tìm kiếm (document) — dùng đúng loại giúp độ chính
 * xác truy hồi (retrieval) cao hơn so với dùng chung 1 kiểu.
 */
public interface EmbeddingProvider {
  int dimension();

  float[] embedDocument(String text);

  float[] embedQuery(String text);
}
