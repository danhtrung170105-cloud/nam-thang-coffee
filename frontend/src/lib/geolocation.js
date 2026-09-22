// Định vị trình duyệt + tra ngược toạ độ sang địa chỉ đọc được, kiểu "dùng vị trí hiện tại"
// trên Google Maps/Shopee — dùng chung cho form Đăng ký và Sổ địa chỉ (Thông tin & cài đặt).
// Dùng Nominatim (OpenStreetMap), miễn phí và không cần khoá API, phù hợp quy mô đồ án.
export function locateCurrentAddress({ lang = 'vi' } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error(lang === 'en' ? 'Your browser does not support location detection.' : 'Trình duyệt của bạn không hỗ trợ định vị.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=${lang}`);
          if (!response.ok) throw new Error('reverse-geocode failed');
          const data = await response.json();
          resolve(data?.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
        } catch {
          // Không tra được địa chỉ dạng chữ (mất mạng/API chặn) — vẫn trả toạ độ để khách
          // không phải bấm lại từ đầu; họ luôn sửa tay được trong ô địa chỉ ngay sau đó.
          resolve(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
        }
      },
      (geoError) => {
        reject(new Error(geoError.code === geoError.PERMISSION_DENIED
          ? (lang === 'en' ? 'Location access was denied. Please type your address instead.' : 'Bạn đã từ chối quyền truy cập vị trí. Vui lòng nhập địa chỉ thủ công.')
          : (lang === 'en' ? 'Could not get your current location. Please try again or type your address.' : 'Không thể lấy vị trí hiện tại. Vui lòng thử lại hoặc nhập địa chỉ thủ công.')));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}
