/** Hỗ trợ định vị GPS thiết bị, kiểm tra quyền GPS & tính khoảng cách Haversine */

export function isPolicyBlockedMessage(msg) {
  return /permissions?\s*policy|disabled in this document|origin does not have permission/i.test(String(msg || ''));
}

export function getCurrentPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      reject(new Error('Trình duyệt hoặc thiết bị này không hỗ trợ định vị GPS.'));
      return;
    }
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      reject(new Error('Trình duyệt yêu cầu kết nối bảo mật (HTTPS) để xin quyền GPS từ thiết bị.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude),
          lng: Number(pos.coords.longitude),
          accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        });
      },
      (err) => {
        if (isPolicyBlockedMessage(err.message)) {
          reject(new Error('Trang đang chạy trong khung xem trước bị hạn chế quyền GPS. Vui lòng mở bằng đường dẫn trực tiếp trên trình duyệt (HTTPS).'));
        } else if (err.code === 1) {
          reject(new Error('Bạn chưa cấp quyền định vị GPS cho trang web. Hãy bấm biểu tượng ổ khoá/Cài đặt trên thanh địa chỉ trình duyệt và chọn “Cho phép Vị trí”, rồi thử lại.'));
        } else if (err.code === 2) {
          reject(new Error('Không xác định được vị trí GPS hiện tại. Hãy bật Vị trí/GPS trên điện thoại hoặc Wi-Fi rồi thử lại.'));
        } else if (err.code === 3) {
          reject(new Error('Hết thời gian chờ tín hiệu GPS. Vui lòng di chuyển ra nơi thoáng hơn và thử lại.'));
        } else {
          reject(new Error(err.message || 'Không thể lấy toạ độ GPS từ thiết bị.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
        ...options,
      },
    );
  });
}

/** Kiểm tra trạng thái quyền GPS hiện tại của trình duyệt: 'granted' | 'prompt' | 'denied' | 'unsupported' */
export async function getGpsPermissionState() {
  if (typeof window === 'undefined' || !navigator.geolocation) return 'unsupported';
  if (!navigator.permissions?.query) return 'prompt';
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state || 'prompt';
  } catch {
    return 'prompt';
  }
}

/** Theo dõi thay đổi trạng thái quyền GPS theo thời gian thực */
export function watchGpsPermission(onChange) {
  if (typeof window === 'undefined' || !navigator.permissions?.query) return () => {};
  let active = true;
  let permStatus = null;
  const handler = () => {
    if (active && permStatus) onChange(permStatus.state);
  };
  navigator.permissions.query({ name: 'geolocation' }).then((status) => {
    if (!active) return;
    permStatus = status;
    onChange(status.state);
    status.addEventListener?.('change', handler);
  }).catch(() => {});
  return () => {
    active = false;
    permStatus?.removeEventListener?.('change', handler);
  };
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(Number(lat1))) * Math.cos(toRad(Number(lat2))) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistance(meters) {
  if (meters == null || !Number.isFinite(Number(meters))) return '—';
  const m = Math.round(Number(meters));
  if (m >= 1000) return `${(m / 1000).toFixed(2).replace('.', ',')} km`;
  return `${m} m`;
}

export function formatCoords(lat, lng) {
  if (lat == null || lng == null) return '—';
  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

export function mapLink(lat, lng) {
  if (lat == null || lng == null) return null;
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=17/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
}
