export function preferenceText(item) {
  return [item.sugar && `Đường: ${item.sugar}`, item.ice && `Đá: ${item.ice}`, item.note].filter(Boolean).join(' · ');
}

export default function ItemPreferences({ item }) {
  const text = preferenceText(item);
  return text ? <small style={{ display: 'block', marginTop: 3 }}>{text}</small> : null;
}
