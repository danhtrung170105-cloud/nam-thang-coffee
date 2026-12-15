import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { REALTIME_BASE_URL } from './api';

// Không có URL realtime thì không tạo SockJS client. Điều này giữ website hoạt động bình thường
// khi Render realtime-service chưa được deploy, đồng thời chặn retry/CORS vô hạn vào service sai.
const WS_URL = REALTIME_BASE_URL
  ? REALTIME_BASE_URL.replace(/\/api\/?$/, '') + '/ws'
  : null;

let sharedClient = null;
const listeners = new Map(); // topic -> Set<fn>

function ensureClient() {
  if (!WS_URL) return null;
  if (sharedClient) return sharedClient;
  sharedClient = new Client({
    webSocketFactory: () => new SockJS(WS_URL),
    reconnectDelay: 4000,
    onConnect: () => {
      // STOMP subscriptions thuộc phiên kết nối cũ, phải đăng ký lại sau reconnect.
      subscriptions.clear();
      for (const topic of listeners.keys()) {
        subscribeTopic(topic);
      }
    },
  });
  sharedClient.activate();
  return sharedClient;
}

const subscriptions = new Map(); // topic -> stomp subscription

function subscribeTopic(topic) {
  if (!sharedClient || !sharedClient.connected) return;
  if (subscriptions.has(topic)) return;
  const sub = sharedClient.subscribe(topic, (message) => {
    const handlers = listeners.get(topic);
    if (!handlers) return;
    let payload = null;
    try {
      payload = JSON.parse(message.body);
    } catch {
      payload = message.body;
    }
    handlers.forEach((fn) => fn(payload));
  });
  subscriptions.set(topic, sub);
}

/** Đăng ký nhận realtime từ 1 topic STOMP (vd /topic/orders, /topic/kitchen, /topic/tables). */
export function useRealtime(topic, onMessage) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!topic) return undefined;
    const client = ensureClient();
    const fn = (payload) => handlerRef.current && handlerRef.current(payload);
    if (!listeners.has(topic)) listeners.set(topic, new Set());
    listeners.get(topic).add(fn);
    if (client?.connected) subscribeTopic(topic);

    return () => {
      const handlers = listeners.get(topic);
      if (handlers) {
        handlers.delete(fn);
        if (handlers.size === 0) {
          listeners.delete(topic);
          const sub = subscriptions.get(topic);
          if (sub) {
            sub.unsubscribe();
            subscriptions.delete(topic);
          }
        }
      }
    };
  }, [topic]);
}
