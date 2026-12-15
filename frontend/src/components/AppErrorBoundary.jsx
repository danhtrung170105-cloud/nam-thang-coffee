import { Component } from 'react';

// MỚI (tự động tải lại khi lỗi do bản deploy mới, không bắt khách tự bấm): sau khi Vercel
// deploy bản mới, tab đang mở sẵn từ trước vẫn giữ tên file JS/CSS theo hash bản CŨ — chuyển
// sang route/đoạn code chưa từng tải trong tab đó sẽ gọi import() tới đúng file đã không còn
// tồn tại trên server nữa, ném lỗi dạng "Failed to fetch dynamically imported module"/"Loading
// chunk failed". Trước đây MỌI lỗi React đều dừng lại ở màn hình này, bắt khách tự bấm "Tải
// lại trang" — riêng nhóm lỗi do bản deploy cũ này thì tải lại là tự khỏi, nên tự làm luôn.
const RELOAD_ONCE_KEY = 'namthang.reloadedAfterChunkError';

function isStaleDeployError(error) {
  const message = String(error?.message || error || '');
  return /fetch dynamically imported module|loading chunk|importing a module script failed|dynamically imported module|failed to fetch|networkerror|css chunk/i.test(message);
}

/** Không để một lỗi giao diện biến toàn bộ website thành trang trắng trên production. */
export default class AppErrorBoundary extends Component {
  state = { hasError: false };

  componentDidMount() {
    // Tab đã tải thành công bản mới thì mở lại quyền tự phục hồi cho lần deploy sau.
    // Trước đây key này tồn tại suốt phiên tab khiến chỉ lần cập nhật đầu tự tải lại.
    try {
      sessionStorage.removeItem(RELOAD_ONCE_KEY);
    } catch {
      /* sessionStorage có thể bị chặn */
    }
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    if (!isStaleDeployError(error)) return;
    let alreadyReloaded = false;
    try {
      // Chỉ tự tải lại 1 LẦN cho mỗi phiên tab — tránh lặp tải lại vô hạn nếu tải lại rồi
      // vẫn còn lỗi (khi đó là lỗi thật, không phải do bản deploy cũ, nên hiện màn hình cho
      // khách tự bấm như bình thường).
      alreadyReloaded = sessionStorage.getItem(RELOAD_ONCE_KEY) === '1';
    } catch {
      /* trình duyệt chặn sessionStorage (VD chế độ ẩn danh) — coi như chưa tải lại lần nào */
    }
    if (alreadyReloaded) return;
    try {
      sessionStorage.setItem(RELOAD_ONCE_KEY, '1');
    } catch {
      /* không lưu được thì vẫn cứ tải lại, chỉ là mất khả năng chặn lặp lần sau */
    }
    window.location.reload();
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error-boundary">
          <section>
            <span>Năm Tháng Coffee</span>
            <h1>Không thể mở trang này</h1>
            <p>Đã có gián đoạn tạm thời. Bạn hãy thử lại sau ít phút.</p>
            <button type="button" onClick={() => window.location.reload()}>Thử lại</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
