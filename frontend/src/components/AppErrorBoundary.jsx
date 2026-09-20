import { Component } from 'react';

/** Không để một lỗi giao diện biến toàn bộ website thành trang trắng trên production. */
export default class AppErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error-boundary">
          <section>
            <span>NĂM THÁNG COFFEE</span>
            <h1>Không thể hiển thị trang này</h1>
            <p>Trang có thể vừa được cập nhật. Vui lòng tải lại để nhận phiên bản mới nhất.</p>
            <button type="button" onClick={() => window.location.reload()}>Tải lại trang</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
