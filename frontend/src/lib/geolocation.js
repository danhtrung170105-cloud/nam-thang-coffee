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
          if (!data?.display_name) throw new Error('reverse-geocode empty');
          resolve(data.display_name);
        } catch {
          // Không tra được địa chỉ dạng chữ (mất mạng/API chặn/không có kết quả) — không được
          // âm thầm điền toạ độ thô vào ô địa chỉ như một địa chỉ hợp lệ, vì khách thường không
          // để ý và lưu luôn, khiến người giao hàng nhận được "21.05, 105.73" thay vì địa chỉ
          // đọc được. Báo lỗi để khách biết và tự gõ địa chỉ thay vào đó.
          reject(new Error(lang === 'en'
            ? 'Could not determine a readable address for your location. Please type your address instead.'
            : 'Không xác định được địa chỉ dạng chữ từ vị trí của bạn. Vui lòng nhập địa chỉ thủ công.'));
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
