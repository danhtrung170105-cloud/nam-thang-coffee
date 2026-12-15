import { Check } from 'lucide-react';
import { useLanguage } from '../lib/useLanguage';

// MỚI (đơn giản hoá luồng gọi món→thanh toán): thanh 2 bước "Gọi món → Thanh toán" hiển thị
// ở đầu trang Thực đơn và trang Xác nhận đặt món, giúp khách luôn biết đang ở bước nào — mẫu
// UX phổ biến ở các trang gọi món/thanh toán nổi tiếng (Toast, Amazon checkout, OpenTable).
// Không gắn với "đặt bàn trước" (đó là bước tuỳ chọn, không phải khách nào cũng đi qua — khách
// quét QR tại bàn vào thẳng bước Gọi món) nên chỉ có đúng 2 bước áp dụng cho mọi hình thức
// nhận hàng (tại quán/mang về/giao hàng).
const STEPS = [
  { key: 'menu', label: 'Gọi món' },
  { key: 'checkout', label: 'Thanh toán' },
];

export default function OrderFlowSteps({ current }) {
  const english = useLanguage() === 'en';
  const currentIndex = STEPS.findIndex((step) => step.key === current);
  return (
    <ol className="order-flow-steps" aria-label="Các bước gọi món">
      {STEPS.map((step, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'upcoming';
        return (
          <li key={step.key} className={`order-flow-step is-${state}`}>
            <span className="order-flow-step-dot" aria-hidden="true">
              {state === 'done' ? <Check size={13} /> : index + 1}
            </span>
            <span className="order-flow-step-label">{english ? (step.key === 'menu' ? 'Order' : 'Checkout') : step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
