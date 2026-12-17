const nf = new Intl.NumberFormat("vi-VN");

/** 4500 -> "4.500" */
export function so(n: number): string {
  return nf.format(Math.round(n || 0));
}

/** 4500 -> "4.500 đ" */
export function tien(n: number): string {
  return `${so(n)} đ`;
}

/**
 * Tên phiếu để hiện trong tiêu đề, thông báo: kèm số thứ tự trong ngày nếu có.
 * Ví dụ "PB-2026-0012 · STT 3".
 */
export function tenPhieu(p: { soPhieu: string; soThuTu?: number }): string {
  return p.soThuTu ? `${p.soPhieu} · STT ${p.soThuTu}` : p.soPhieu;
}

/** "2026-10-02" -> "02/10/2026" */
export function ngayVN(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** Ngày hôm nay theo giờ địa phương, dạng YYYY-MM-DD. */
export function homNay(): string {
  return ngayDiaPhuong(new Date());
}

function ngayDiaPhuong(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Ngày đầu tháng của mốc thời gian (mặc định hôm nay), dạng YYYY-MM-DD. */
export function dauThang(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-01`;
}

/** Ngày hôm nay lùi lại n ngày, dạng YYYY-MM-DD. */
export function luiNgay(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ngayDiaPhuong(d);
}

/** Chữ cái đầu của hai từ cuối trong họ tên: "Nguyễn Văn An" -> "VA". */
export function chuDau(hoTen: string): string {
  const s = (hoTen || "").trim();
  if (!s) return "?";
  return s
    .split(/\s+/)
    .slice(-2)
    .map((tu) => tu.charAt(0))
    .join("")
    .toUpperCase();
}

/** Chuẩn hoá tiếng Việt để tìm kiếm không dấu. */
export function boDau(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/** So khớp tìm kiếm: gõ không dấu vẫn ra kết quả. */
export function khop(target: string, query: string): boolean {
  if (!query) return true;
  return boDau(target).includes(boDau(query));
}

/** ISO time -> "vừa xong", "3 phút trước", "2 ngày trước"… */
export function thoiGianTruoc(iso: string, now = Date.now()): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const giay = Math.max(0, Math.floor((now - t) / 1000));
  if (giay < 45) return "vừa xong";
  if (giay < 3600) return `${Math.floor(giay / 60)} phút trước`;
  if (giay < 86400) return `${Math.floor(giay / 3600)} giờ trước`;
  if (giay < 86400 * 7) return `${Math.floor(giay / 86400)} ngày trước`;
  return new Date(t).toLocaleDateString("vi-VN");
}

export function docSoThanhChu(n: number): string {
  n = Math.round(n || 0);
  if (n === 0) return "Không đồng";
  const chuso = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const hang = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
  const doc3 = (num: number, full: boolean): string => {
    const tram = Math.floor(num / 100);
    const chuc = Math.floor((num % 100) / 10);
    const dv = num % 10;
    const parts: string[] = [];
    if (tram > 0 || full) parts.push(`${chuso[tram]} trăm`);
    if (chuc > 1) {
      parts.push(`${chuso[chuc]} mươi`);
      if (dv === 1) parts.push("mốt");
      else if (dv === 5) parts.push("lăm");
      else if (dv > 0) parts.push(chuso[dv]);
    } else if (chuc === 1) {
      parts.push("mười");
      if (dv === 5) parts.push("lăm");
      else if (dv > 0) parts.push(chuso[dv]);
    } else if (dv > 0) {
      if (tram > 0 || full) parts.push("lẻ");
      parts.push(chuso[dv]);
    }
    return parts.join(" ");
  };
  const nhom: number[] = [];
  let rest = n;
  while (rest > 0) {
    nhom.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  }
  const out: string[] = [];
  for (let i = nhom.length - 1; i >= 0; i--) {
    if (nhom[i] === 0) continue;
    out.push(`${doc3(nhom[i], i !== nhom.length - 1)} ${hang[i]}`.trim());
  }
  const s = out.join(" ").replace(/\s+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1) + " đồng";
}
