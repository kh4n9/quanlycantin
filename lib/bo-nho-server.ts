/**
 * Bộ nhớ tạm phía máy chủ cho dữ liệu đọc nhiều, ghi ít (mặt hàng, can phạm,
 * danh sách phiếu, báo cáo…).
 *
 * Mỗi lần ghi dữ liệu nghiệp vụ gọi `danhDauDuLieuDoi()` để tăng phiên bản.
 * Mục tạm nào còn phiên bản cũ sẽ được tính lại thay vì trả dữ liệu cũ, nên
 * người dùng vẫn thấy thay đổi ngay mà không phải hy sinh tốc độ đọc.
 */

type MucTam = { luc: number; phienBan: number; duLieu: Promise<unknown> };

/** Giữ tối đa chừng này mục để bộ nhớ tiến trình không phình theo số khoảng ngày. */
const TOI_DA_MUC = 48;

declare global {
  var __phienBanDuLieu: number | undefined;
  var __boNhoMayChu: Map<string, MucTam> | undefined;
}

function boNho(): Map<string, MucTam> {
  if (!globalThis.__boNhoMayChu) globalThis.__boNhoMayChu = new Map();
  return globalThis.__boNhoMayChu;
}

/** Gọi sau mọi thao tác ghi dữ liệu để vô hiệu hoá các mục đã lưu tạm. */
export function danhDauDuLieuDoi(): void {
  globalThis.__phienBanDuLieu = (globalThis.__phienBanDuLieu ?? 0) + 1;
}

/**
 * Dùng lại kết quả tính trong `hanMs` mili giây, miễn là dữ liệu chưa đổi.
 * Promise đang tính cũng được chia sẻ nên nhiều yêu cầu trùng nhau cùng lúc
 * chỉ chạy một lượt truy vấn / tính toán.
 */
export function nhoTheoDuLieu<T>(khoa: string, hanMs: number, tinh: () => Promise<T>): Promise<T> {
  const phienBan = globalThis.__phienBanDuLieu ?? 0;
  const map = boNho();
  const bayGio = Date.now();
  const cu = map.get(khoa);
  if (cu && cu.phienBan === phienBan && bayGio - cu.luc < hanMs) {
    return cu.duLieu as Promise<T>;
  }

  const duLieu = tinh().catch((e) => {
    if (map.get(khoa)?.duLieu === duLieu) map.delete(khoa);
    throw e;
  });
  // Map giữ thứ tự chèn: xoá mục cũ nhất khi vượt hạn mức.
  if (!map.has(khoa) && map.size >= TOI_DA_MUC) {
    const dau = map.keys().next();
    if (!dau.done) map.delete(dau.value);
  }
  map.set(khoa, { luc: bayGio, phienBan, duLieu });
  return duLieu;
}
