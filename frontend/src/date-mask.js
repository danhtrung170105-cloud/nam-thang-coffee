// Chuẩn hóa các ô lọc ngày theo DD/MM/YYYY ngay trong lúc người dùng nhập.
function formatDate(value) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

window.addEventListener('input', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.placeholder !== 'DD/MM/YYYY') return;
  const nextValue = formatDate(input.value);
  if (nextValue === input.value) return;
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(input, nextValue);
}, true);

