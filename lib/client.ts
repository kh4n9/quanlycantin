"use client";

import type { Quyen } from "./quyen";
import type { NhatKy } from "./nhat-ky";
import type { CanPhamGoiY, LineInput, NguoiDungCongKhai, Order, Product, Settings } from "./types";

/** Lỗi trả về từ API kèm mã trạng thái, để chỗ gọi biết là 401 hay 403. */
export class LoiApi extends Error {
  ma: number;
  constructor(message: string, ma: number) {
    super(message);
    this.ma = ma;
  }
}

/* -------------------------- Bộ nhớ tạm phía trình duyệt -------------------------- */

const HAN_CACHE_MS = 60_000;
const HAN_DON_HANG_MS = 20_000;
const HAN_BAO_CAO_MS = 20_000;
/** Giới hạn số mục để bộ nhớ tạm không phình theo số tổ hợp bộ lọc. */
const TOI_DA_MUC_CACHE = 80;

const boNho = new Map<string, { luc: number; duLieu: Promise<unknown> }>();

/**
 * Dùng lại dữ liệu vừa tải trong vài chục giây để đổi qua lại giữa các màn
 * hình / đổi bộ lọc không phải gọi máy chủ lại từ đầu. Promise đang chạy cũng
 * được dùng chung nên các màn hình mở cùng lúc chỉ gửi một yêu cầu.
 * Mọi thao tác ghi liên quan đều xoá bộ nhớ tạm nên dữ liệu của chính mình
 * luôn mới.
 */
function coNho<T>(khoa: string, nap: () => Promise<T>, hanMs = HAN_CACHE_MS): Promise<T> {
  const cu = boNho.get(khoa);
  if (cu && Date.now() - cu.luc < hanMs) return cu.duLieu as Promise<T>;
  const duLieu = nap().catch((e) => {
    if (boNho.get(khoa)?.duLieu === duLieu) boNho.delete(khoa);
    throw e;
  });
  if (!boNho.has(khoa) && boNho.size >= TOI_DA_MUC_CACHE) {
    const dau = boNho.keys().next();
    if (!dau.done) boNho.delete(dau.value);
  }
  boNho.set(khoa, { luc: Date.now(), duLieu });
  return duLieu;
}

/** Xoá mọi mục có khoá trùng hoặc bắt đầu bằng `tienTo + "|"`. */
function xoaNho(...tienTo: string[]): void {
  for (const khoa of [...boNho.keys()]) {
    if (tienTo.some((t) => khoa === t || khoa.startsWith(`${t}|`))) boNho.delete(khoa);
  }
}

async function sauKhiDoi<T>(khoa: string[], viec: Promise<T>): Promise<T> {
  const kq = await viec;
  xoaNho(...khoa);
  return kq;
}

/** Các mục phụ thuộc vào danh sách phiếu / báo cáo / thùng rác. */
const PHU_THUOC_PHIEU = ["canPham", "orders", "baoCao", "demThungRac", "thungRac"];

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new LoiApi((data as { error?: string })?.error || `Lỗi ${res.status}`, res.status);
  return data as T;
}

/**
 * Dạng báo cáo trên đường truyền.
 *
 * Mỗi phiếu chỉ được gửi một lần trong `phieuTomTat`; hai bảng theo ngày và
 * theo can phạm giữ danh sách id thay vì chép lại nguyên nội dung phiếu. Trước
 * đây cùng một phiếu được gửi hai lần nên gói tin phình gần gấp đôi.
 */
export type BaoCaoThuGon = Omit<BaoCao, "theoNgay" | "theoCanPham"> & {
  phieuTomTat: PhieuTomTat[];
  theoNgay: (Omit<BaoCao["theoNgay"][number], "phieu"> & { phieu: string[] })[];
  theoCanPham: (Omit<BaoCao["theoCanPham"][number], "phieu"> & { phieu: string[] })[];
};

/** Nối id trở lại thành nội dung phiếu để phần giao diện dùng như cũ. */
export function noiPhieuBaoCao(kq: BaoCaoThuGon): BaoCao {
  const theo = new Map(kq.phieuTomTat.map((p) => [p.id, p]));
  const noi = (ids: string[]) => ids.map((id) => theo.get(id)).filter((p): p is PhieuTomTat => p !== undefined);
  const { phieuTomTat: _bo, ...con } = kq;
  return {
    ...con,
    theoNgay: kq.theoNgay.map((n) => ({ ...n, phieu: noi(n.phieu) })),
    theoCanPham: kq.theoCanPham.map((p) => ({ ...p, phieu: noi(p.phieu) })),
  };
}

/** Thông tin vắn tắt của một phiếu, dùng trong các hộp chi tiết của báo cáo. */
export type PhieuTomTat = {
  id: string;
  soPhieu: string;
  ngay: string;
  hoTen: string;
  namSinh: number;
  buongGiam: string;
  soMatHang: number;
  soLuong: number;
  tongTien: number;
  conThieu: number;
  kiemLuc: string;
  kiemGhiChu: string;
  ghiChu: string;
};

/** Một dòng của mặt hàng trong một phiếu cụ thể. */
export type PhieuHangTomTat = {
  id: string;
  soPhieu: string;
  ngay: string;
  hoTen: string;
  namSinh: number;
  buongGiam: string;
  soLuong: number;
  thanhTien: number;
  conThieu: number;
};

export type MatHangTomTat = {
  productId: string;
  ma: string;
  ten: string;
  donViTinh: string;
  soLuong: number;
  thanhTien: number;
};

export type BaoCao = {
  tongQuan: {
    doanhThu: number;
    soPhieu: number;
    soMatHang: number;
    soLuongHang: number;
    soCanPham: number;
    /** Số phiếu đang còn nợ hàng can phạm */
    soPhieuThieu: number;
    /** Tổng số lượng hàng còn thiếu chưa bù */
    tongLuongThieu: number;
    coDungTien: boolean;
  };
  /** Số liệu của khoảng thời gian ngay trước đó, cùng độ dài. */
  soSanh: {
    tu: string;
    den: string;
    doanhThu: number;
    soPhieu: number;
    soLuongHang: number;
    soMatHang: number;
    soCanPham: number;
  } | null;
  /** Hàng còn thiếu đã sắp theo buồng rồi tới phiếu — dùng để in đi phát */
  thieuTheoPhieu: {
    id: string;
    buongGiam: string;
    soPhieu: string;
    ngay: string;
    hoTen: string;
    ma: string;
    ten: string;
    donViTinh: string;
    conThieu: number;
    ghiChu: string;
  }[];
  /** Hàng còn thiếu, gom theo mặt hàng kèm danh sách phiếu liên quan */
  hangThieu: {
    productId: string;
    ma: string;
    ten: string;
    donViTinh: string;
    conThieu: number;
    phieu: { id: string; soPhieu: string; ngay: string; hoTen: string; buongGiam: string; conThieu: number }[];
  }[];
  theoNgay: { ngay: string; soPhieu: number; soLuongHang: number; doanhThu: number; phieu: PhieuTomTat[] }[];
  theoHang: {
    productId: string;
    ma: string;
    ten: string;
    donViTinh: string;
    soLuong: number;
    doanhThu: number;
    soPhieu: number;
    soCanPham: number;
    phieu: PhieuHangTomTat[];
  }[];
  theoCanPham: {
    id: string;
    hoTen: string;
    namSinh: number;
    buongGiam: string;
    soPhieu: number;
    soLuongHang: number;
    doanhThu: number;
    lanDau: string;
    lanCuoi: string;
    soMatHang: number;
    hang: MatHangTomTat[];
    phieu: PhieuTomTat[];
  }[];
};

/** Nội dung một phiếu bán, dùng chung cho cả lập mới và sửa phiếu. */
export type DuLieuPhieu = {
  ngay: string;
  hoTen: string;
  namSinh: number;
  buongGiam: string;
  ghiChu: string;
  items: LineInput[];
  /**
   * Số thứ tự trong ngày, tính từ 1.
   * - Số dương: người dùng nhập tay, máy chủ kiểm trùng.
   * - 0: yêu cầu lấy số còn trống nhỏ nhất trong ngày.
   * - Bỏ trống: khi tạo phiếu là tự động; khi sửa phiếu là giữ nguyên số cũ
   *   (trừ lúc đổi ngày — máy chủ tự đánh lại cho ngày mới).
   */
  soThuTu?: number;
};

export type DuLieuTaiKhoan = {
  tenDangNhap: string;
  hoTen: string;
  matKhau: string;
  quyen: Quyen[];
  dangHoatDong: boolean;
};

export const apiClient = {
  /* ------------------------------ Xác thực ------------------------------ */
  toi: () => api<{ nguoiDung: NguoiDungCongKhai; caiDat: Settings }>("/api/auth/toi"),
  dangNhap: (tenDangNhap: string, matKhau: string) =>
    api<{ nguoiDung: NguoiDungCongKhai }>("/api/auth/dang-nhap", {
      method: "POST",
      body: JSON.stringify({ tenDangNhap, matKhau }),
    }),
  dangXuat: () => api<{ ok: boolean }>("/api/auth/dang-xuat", { method: "POST" }),
  /** Báo màn hình đang mở để màn Tài khoản hiển thị trạng thái truy cập. */
  hienDien: (trang: string, thietBi: string) =>
    api<{ ok: boolean }>("/api/hien-dien", {
      method: "POST",
      body: JSON.stringify({ trang, thietBi }),
      keepalive: true,
    }),
  doiMatKhau: (matKhauCu: string, matKhauMoi: string) =>
    api<{ ok: boolean }>("/api/auth/doi-mat-khau", {
      method: "POST",
      body: JSON.stringify({ matKhauCu, matKhauMoi }),
    }),

  /* ------------------------------ Tài khoản ------------------------------ */
  dsTaiKhoan: () => api<{ nguoiDung: NguoiDungCongKhai[] }>("/api/tai-khoan"),
  themTaiKhoan: (body: DuLieuTaiKhoan) =>
    api<{ nguoiDung: NguoiDungCongKhai }>("/api/tai-khoan", { method: "POST", body: JSON.stringify(body) }),
  suaTaiKhoan: (id: string, body: Partial<DuLieuTaiKhoan> & { matKhauMoi?: string }) =>
    api<{ nguoiDung: NguoiDungCongKhai }>(`/api/tai-khoan/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  xoaTaiKhoan: (id: string) =>
    api<{ ok: boolean; hoTen: string }>(`/api/tai-khoan/${id}`, { method: "DELETE" }),

  /* ------------------------------ Nghiệp vụ ------------------------------ */
  products: () => coNho("products", () => api<{ products: Product[] }>("/api/products")),
  themHang: (body: Partial<Product>) =>
    sauKhiDoi(["products"], api<{ product: Product }>("/api/products", { method: "POST", body: JSON.stringify(body) })),
  suaHang: (id: string, body: Partial<Product>) =>
    sauKhiDoi(
      ["products"],
      api<{ product: Product }>(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    ),
  xoaHang: (id: string) =>
    sauKhiDoi(["products"], api<{ daAn: boolean; ten: string }>(`/api/products/${id}`, { method: "DELETE" })),

  /** Danh sách can phạm suy ra từ các phiếu bán cũ, dùng cho ô gợi ý. */
  canPham: () => coNho("canPham", () => api<{ canPham: CanPhamGoiY[] }>("/api/can-pham")),

  orders: (q = "") =>
    coNho(
      `orders|${q}`,
      () => api<{ orders: Order[] }>(`/api/orders${q ? `?${q}` : ""}`),
      HAN_DON_HANG_MS,
    ),
  /** Số thứ tự còn trống nhỏ nhất trong ngày, để gợi ý trên form phiếu. */
  soThuTuTrong: (ngay: string, boQua = "") =>
    api<{ soThuTu: number }>(
      `/api/orders/so-thu-tu?ngay=${encodeURIComponent(ngay)}${boQua ? `&boQua=${encodeURIComponent(boQua)}` : ""}`,
    ),
  /** Lấy đầy đủ một phiếu, dùng cho hộp chi tiết phiếu dùng chung. */
  layPhieuBan: (id: string) => api<{ order: Order }>(`/api/orders/${id}`),
  themPhieuBan: (body: DuLieuPhieu) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>("/api/orders", { method: "POST", body: JSON.stringify(body) }),
    ),
  /** Sửa phiếu bán: gửi trường nào thì cập nhật trường đó (màn Kiểm phiếu chỉ gửi items). */
  suaPhieuBan: (id: string, body: Partial<DuLieuPhieu>) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    ),
  /** Chuyển phiếu vào thùng rác kèm lý do (phục hồi được). */
  xoaPhieuBan: (id: string, lyDo = "") =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ ok: boolean; soPhieu: string }>(`/api/orders/${id}`, {
        method: "DELETE",
        body: JSON.stringify({ lyDo }),
      }),
    ),
  demThungRac: () =>
    coNho("demThungRac", () => api<{ soLuong: number }>("/api/thung-rac?dem=1"), HAN_DON_HANG_MS),
  thungRac: () =>
    coNho(
      "thungRac",
      () => api<{ orders: Order[]; soNgayGiuThungRac: number; daXoaTuDong: number }>("/api/thung-rac"),
      HAN_DON_HANG_MS,
    ),
  phucHoiPhieuBan: (id: string) =>
    sauKhiDoi(PHU_THUOC_PHIEU, api<{ order: Order }>(`/api/orders/${id}/phuc-hoi`, { method: "POST" })),
  xoaVinhVienPhieuBan: (id: string) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ ok: boolean; soPhieu: string }>(`/api/orders/${id}/xoa-vinh-vien`, { method: "DELETE" }),
    ),
  /** Ghi số lượng còn thiếu của từng mặt hàng: { [productId]: số lượng } */
  ghiThieuHang: (id: string, thieu: Record<string, number>) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}/thieu-hang`, {
        method: "POST",
        body: JSON.stringify({ thieu }),
      }),
    ),
  /** Ghi một lần bù hàng: { [productId]: số lượng bù } */
  ghiBuHang: (id: string, bu: Record<string, number>, ngay: string, ghiChu: string) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}/bu-hang`, {
        method: "POST",
        body: JSON.stringify({ bu, ngay, ghiChu }),
      }),
    ),
  /** Sửa một lần bù đã ghi: `viTri` là chỉ số trong danh sách lần bù của dòng hàng. */
  suaLanBuHang: (
    id: string,
    productId: string,
    viTri: number,
    soLuong: number,
    ngay: string,
    ghiChu: string,
  ) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}/bu-hang`, {
        method: "PATCH",
        body: JSON.stringify({ productId, viTri, soLuong, ngay, ghiChu }),
      }),
    ),
  /** Xoá một lần bù đã ghi nhầm. */
  xoaLanBuHang: (id: string, productId: string, viTri: number) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}/bu-hang`, {
        method: "DELETE",
        body: JSON.stringify({ productId, viTri }),
      }),
    ),

  danhDauDaKiem: (id: string, ghiChu: string) =>
    sauKhiDoi(
      PHU_THUOC_PHIEU,
      api<{ order: Order }>(`/api/orders/${id}/kiem`, { method: "POST", body: JSON.stringify({ ghiChu }) }),
    ),
  boDanhDauKiem: (id: string) =>
    sauKhiDoi(PHU_THUOC_PHIEU, api<{ order: Order }>(`/api/orders/${id}/kiem`, { method: "DELETE" })),

  /** Máy chủ gửi dạng thu gọn; nối lại ngay tại đây để phần giao diện không đổi. */
  baoCao: (tu: string, den: string) =>
    coNho(
      `baoCao|${tu}|${den}`,
      async () =>
        noiPhieuBaoCao(
          await api<BaoCaoThuGon>(`/api/reports?tu=${encodeURIComponent(tu)}&den=${encodeURIComponent(den)}`),
        ),
      HAN_BAO_CAO_MS,
    ),

  nhatKy: (q = "") =>
    api<{ nhatKy: NhatKy[]; tong: number; trang: number; coTrang: number; soTrang: number }>(
      `/api/nhat-ky${q ? `?${q}` : ""}`,
    ),

  settings: () => api<{ settings: Settings }>("/api/settings"),
  luuSettings: (body: Partial<Settings>) =>
    api<{ settings: Settings }>("/api/settings", { method: "PATCH", body: JSON.stringify(body) }),

  xoaHetDuLieu: () =>
    sauKhiDoi(
      ["products", ...PHU_THUOC_PHIEU],
      api<{ ok: boolean; soHang: number; soPhieu: number }>("/api/data", { method: "DELETE" }),
    ),
  /** Chỉ đếm số mặt hàng và số phiếu, không tải nội dung. */
  demDuLieu: () => api<{ soHang: number; soPhieu: number }>("/api/data"),

  napDuLieuMau: (ghiDe = false) =>
    sauKhiDoi(
      ["products", ...PHU_THUOC_PHIEU],
      api<{ soHang: number }>("/api/seed", { method: "POST", body: JSON.stringify({ ghiDe }) }),
    ),
};
