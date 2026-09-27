import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import '../components/confirm-dialog.css';

const ConfirmContext = createContext(null);

// Thay cho window.confirm(): hộp thoại xác nhận riêng của Năm Tháng, theo đúng khung
// .modal-backdrop/.modal có sẵn thay vì hộp thoại mặc định của trình duyệt (không theo
// màu thương hiệu, chặn luồng JS, hiển thị xấu trên mobile). Dùng qua hook useConfirm():
//   const confirm = useConfirm();
//   const ok = await confirm({ message: 'Xoá món này?', tone: 'danger' });
//   if (!ok) return;
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolveRef = useRef(null);

  const confirm = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : options;
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setState(opts);
    });
  }, []);

  const settle = (result) => {
    setState(null);
    resolveRef.current?.(result);
    resolveRef.current = null;
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div className="modal-backdrop confirm-dialog-backdrop" onMouseDown={() => settle(false)}>
          <div className="modal confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="round confirm-dialog-close" onClick={() => settle(false)} aria-label="Đóng">
              <X size={16} />
            </button>
            <div className={`confirm-dialog-icon${state.tone === 'danger' ? ' danger' : ''}`} aria-hidden="true">
              <AlertTriangle size={20} />
            </div>
            {state.title && <h2 id="confirm-dialog-title">{state.title}</h2>}
            <p>{state.message}</p>
            <div className="confirm-dialog-actions">
              <button type="button" className="secondary" onClick={() => settle(false)}>
                {state.cancelLabel || 'Để sau'}
              </button>
              <button type="button" className={`primary${state.tone === 'danger' ? ' danger' : ''}`} onClick={() => settle(true)}>
                {state.confirmLabel || 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm phải dùng trong ConfirmProvider');
  return ctx;
}
