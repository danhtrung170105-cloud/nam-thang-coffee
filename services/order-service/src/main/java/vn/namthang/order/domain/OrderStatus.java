package vn.namthang.order.domain;

/** CREATED -> CONFIRMED -> PREPARING -> READY -> SERVED -> COMPLETED, hoặc CANCELLED ở bất kỳ bước nào trước SERVED. */
public enum OrderStatus {
  CREATED, CONFIRMED, PREPARING, READY, SERVED, COMPLETED, CANCELLED
}
