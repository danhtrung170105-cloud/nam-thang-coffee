/**
 * Logo chính thức của quán — vẽ lại bằng SVG (không phải ảnh chụp) để luôn nét ở mọi kích thước:
 * cốc + khói bốc lên phía trên, chữ "NĂM THÁNG" và "COFFEE" xếp bên dưới, giống bản thiết kế gốc.
 * Dùng `currentColor` nên tự đổi màu theo nơi đặt (nâu trên nền kem ở header/sidebar, kem sáng
 * trên nền nâu đậm ở footer) — chỉ cần chỉnh `color` ở CSS của phần tử cha.
 */
export default function BrandLogo({ height = 96, className = '' }) {
  return (
    <svg
      className={`brand-logo${className ? ` ${className}` : ''}`}
      viewBox="0 0 260 320"
      style={{ height, width: 'auto', flex: 'none' }}
      role="img"
      aria-label="Năm Tháng Coffee"
    >
      <g stroke="currentColor" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M95,60 C88,52 102,44 95,36 C88,28 102,20 96,12" />
        <path d="M130,60 C123,52 137,44 130,36 C123,28 137,20 131,12" />
        <path d="M165,60 C158,52 172,44 165,36 C158,28 172,20 166,12" />
      </g>
      <ellipse fill="currentColor" cx="130" cy="216" rx="98" ry="11" />
      <path
        fill="currentColor"
        d="M68,78 L192,78 L186,170 Q184,214 150,214 L110,214 Q76,214 74,170 Z"
      />
      <path
        fill="currentColor"
        d="M190,106 C224,106 240,123 240,144 C240,165 224,182 190,182 L190,164 C213,164 222,156 222,144 C222,132 213,124 190,124 Z"
      />
      <text
        fill="currentColor"
        x="130"
        y="266"
        textAnchor="middle"
        fontFamily="'Playfair Display', Georgia, 'Times New Roman', serif"
        fontSize="34"
        fontWeight="700"
        letterSpacing="1.5"
      >
        NĂM THÁNG
      </text>
      <text
        fill="currentColor"
        x="130"
        y="290"
        textAnchor="middle"
        fontFamily="'Playfair Display', Georgia, 'Times New Roman', serif"
        fontSize="12"
        fontWeight="500"
        letterSpacing="6"
      >
        COFFEE
      </text>
    </svg>
  );
}
