/**
 * Mở hộp thoại in cho danh sách hàng còn thiếu / danh sách phát hàng.
 *
 * Hai danh sách này nằm ở cổng riêng (`#print-thieu`, `#print-phat`); CSS chỉ
 * hiện chúng khi <body> mang class tương ứng. Phải giữ class đó cho tới khi
 * trình duyệt in xong:
 * - Trên iOS Safari, `window.print()` trả về ngay trong khi bảng in còn mở.
 *   Gỡ class ngay sau lời gọi thì lúc máy in đọc DOM, vùng in đã bị
 *   `display: none` và file PDF ra trắng trơn (chỉ còn đầu/chân trang của Safari).
 * - Vì vậy chỉ gỡ khi có sự kiện `afterprint`; nếu trình duyệt không bắn sự
 *   kiện đó thì gỡ sau một lúc đủ lâu.
 */
const THOI_GIAN_GIU_MS = 60_000;

type CheDoIn = "in-thieu" | "in-phat";

let donLanTruoc: (() => void) | null = null;

export function inBangCheDo(cheDo: CheDoIn): void {
  donLanTruoc?.();

  const than = document.body;
  than.classList.remove("in-thieu", "in-phat");
  than.classList.add(cheDo);

  let huyHen: number | undefined;
  const don = () => {
    than.classList.remove(cheDo);
    window.removeEventListener("afterprint", don);
    if (huyHen !== undefined) window.clearTimeout(huyHen);
    if (donLanTruoc === don) donLanTruoc = null;
  };
  donLanTruoc = don;
  window.addEventListener("afterprint", don);
  huyHen = window.setTimeout(don, THOI_GIAN_GIU_MS);

  // Chờ trình duyệt vẽ vùng in (vừa chuyển từ `display: none` sang hiện) rồi
  // mới mở hộp thoại in, để bản chụp đầu tiên đã có nội dung.
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}
