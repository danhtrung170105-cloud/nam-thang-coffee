// Định vị trình duyệt + tra ngược toạ độ sang địa chỉ đọc được, kiểu "dùng vị trí hiện tại"
// trên Google Maps/Shopee — dùng chung cho form Đăng ký và Sổ địa chỉ (Thông tin & cài đặt).
// Ưu tiên Nominatim (OpenStreetMap). Nếu dịch vụ này tạm chặn/chậm, dùng BigDataCloud
// client-side reverse geocoding làm dự phòng. Cả hai chỉ nhận toạ độ thật do khách cấp quyền.
const readableFallbackAddress = (data) => {
  const parts = [data?.locality, data?.city, data?.principalSubdivision, data?.countryName]
    .filter(Boolean)
    .filter((value, index, list) => list.findIndex((item) => item.toLowerCase() === value.toLowerCase()) === index);
  return parts.join(', ');
};

async function reverseGeocode(latitude, longitude, lang) {
  const nominatim = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${latitude}&lon=${longitude}&accept-language=${lang}`,
  );
  if (nominatim.ok) {
    const data = await nominatim.json();
    if (data?.display_name) return data.display_name;
  }
  throw new Error('nominatim unavailable');
}

async function reverseGeocodeFallback(latitude, longitude) {
  const response = await fetch(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=vi`,
  );
  if (!response.ok) throw new Error('fallback unavailable');
  const address = readableFallbackAddress(await response.json());
  if (!address) throw new Error('fallback empty');
  return address;
}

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
          try {
            resolve(await reverseGeocode(latitude, longitude, lang));
          } catch {
            // Nominatim có thể giới hạn request hoặc mất kết nối; chỉ dùng dự phòng khi cần.
            resolve(await reverseGeocodeFallback(latitude, longitude));
          }
        } catch {
          // Không tự điền toạ độ thô vì đó không phải một địa chỉ giao hàng đủ rõ ràng.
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
