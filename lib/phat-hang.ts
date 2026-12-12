// Dựng danh sách phát hàng từ số liệu báo cáo: chọn mặt hàng, gom theo người
// hoặc theo món, rồi sắp xếp theo thứ tự người dùng muốn in.

import type { BaoCao } from "./client";

/** Cách trình bày danh sách phát. */
export type KieuDanhSachPhat = "theo_nguoi" | "chi_tiet" | "theo_mon";

/** Khoá sắp xếp danh sách phát. */
export type SapXepPhat = "buong" | "ten" | "matHang" | "soLuong";

/** Một món hàng của một can phạm. */
export type MonPhat = {
  productId: string;
  ma: string;
  ten: string;
  donViTinh: string;
  nhom: string;
  soLuong: number;
};

/** Một can phạm cùng các món cần phát trong kỳ. */
export type NguoiPhat = {
  khoa: string;
  hoTen: string;
  namSinh: number;
  buongGiam: string;
  mon: MonPhat[];
  tong: number;
};

export type NguoiNhanMon = {
  khoa: string;
  hoTen: string;
  buongGiam: string;
  soLuong: number;
};

/** Một mặt hàng gộp cả kỳ, kèm danh sách người nhận. */
export type MonTongPhat = {
  productId: string;
  ma: string;
  ten: string;
  donViTinh: string;
  nhom: string;
  soLuong: number;
  nguoi: NguoiNhanMon[];
};

/** Một dòng phẳng "người × món" cho kiểu in chi tiết. */
export type DongPhat = {
  khoa: string;
  hoTen: string;
  namSinh: number;
  buongGiam: string;
  mon: MonPhat;
};

export type DanhSachPhat = {
  /** Gộp mỗi can phạm một dòng */
  nguoi: NguoiPhat[];
  /** Mỗi món một dòng */
  dong: DongPhat[];
  /** Gom theo mặt hàng */
  mon: MonTongPhat[];
  tong: { soNguoi: number; soMatHang: number; soLuong: number };
};

export const DS_KIEU_PHAT: { khoa: KieuDanhSachPhat; nhan: string; moTa: string }[] = [
  {
    khoa: "theo_nguoi",
    nhan: "Mỗi can phạm một dòng",
    moTa: "Gộp các món của một người, phát lần lượt từng người một",
  },
  {
    khoa: "chi_tiet",
    nhan: "Mỗi món một dòng",
    moTa: "Tách từng món, có ô ký nhận cho từng dòng",
  },
  {
    khoa: "theo_mon",
    nhan: "Gom theo mặt hàng",
    moTa: "Mỗi mặt hàng một nhóm, tiện soạn hàng trước khi đi phát",
  },
];

export const DS_SAP_XEP_PHAT: { khoa: SapXepPhat; nhan: string }[] = [
  { khoa: "buong", nhan: "Buồng giam → họ tên" },
  { khoa: "ten", nhan: "Họ tên" },
  { khoa: "matHang", nhan: "Mặt hàng" },
  { khoa: "soLuong", nhan: "Số lượng" },
];

/** Sắp xếp phù hợp với kiểu danh sách; kiểu gom theo món chỉ sắp theo món/số lượng. */
export function sapXepHopLe(kieu: KieuDanhSachPhat, sapXep: SapXepPhat): SapXepPhat {
  const hopLe: SapXepPhat[] =
    kieu === "theo_mon" ? ["matHang", "soLuong"] : ["buong", "ten", "matHang", "soLuong"];
  return hopLe.includes(sapXep) ? sapXep : hopLe[0];
}

/* ------------------------------ So sánh ------------------------------ */

function soSanhChuoi(a: string, b: string): number {
  return (a || "").localeCompare(b || "", "vi", { numeric: true });
}

/** Buồng để trống xếp cuối; so sánh kiểu số để B2 đứng trước B12. */
function soSanhBuong(a: string, b: string): number {
  if (!a && b) return 1;
  if (a && !b) return -1;
  return soSanhChuoi(a, b);
}

function apChieu(cmp: number, chieu: 1 | -1): number {
  return chieu < 0 ? -cmp : cmp;
}

/* ------------------------------ Dựng danh sách ------------------------------ */

/**
 * Gom số liệu báo cáo thành danh sách phát.
 *
 * `boChon` là những mặt hàng người dùng đã bỏ tích — nhờ vậy mặt hàng mới bán
 * trong kỳ tự động được chọn mà không phải tích lại từ đầu.
 */
export function dungPhat(
  du: BaoCao | null,
  nhomTheoId: Map<string, string>,
  boChon: Set<string>,
  sapXep: SapXepPhat,
  chieu: 1 | -1,
): DanhSachPhat {
  const rong: DanhSachPhat = {
    nguoi: [],
    dong: [],
    mon: [],
    tong: { soNguoi: 0, soMatHang: 0, soLuong: 0 },
  };
  if (!du) return rong;

  const nguoi: NguoiPhat[] = du.theoCanPham
    .map((p): NguoiPhat => {
      const mon = p.hang
        .filter((h) => !boChon.has(h.productId))
        .map(
          (h): MonPhat => ({
            productId: h.productId,
            ma: h.ma,
            ten: h.ten,
            donViTinh: h.donViTinh,
            nhom: nhomTheoId.get(h.productId) ?? "Khác",
            soLuong: h.soLuong,
          }),
        )
        .sort((a, b) => soSanhChuoi(a.ten, b.ten));
      return {
        khoa: p.id,
        hoTen: p.hoTen,
        namSinh: p.namSinh,
        buongGiam: p.buongGiam,
        mon,
        tong: mon.reduce((s, m) => s + m.soLuong, 0),
      };
    })
    .filter((n) => n.mon.length > 0);

  nguoi.sort((a, b) => {
    switch (sapXep) {
      case "buong": {
        const c = soSanhBuong(a.buongGiam, b.buongGiam);
        return c ? apChieu(c, chieu) : soSanhChuoi(a.hoTen, b.hoTen);
      }
      case "ten":
        return apChieu(soSanhChuoi(a.hoTen, b.hoTen), chieu);
      case "matHang": {
        const c = soSanhChuoi(a.mon[0]?.ten ?? "", b.mon[0]?.ten ?? "");
        return c ? apChieu(c, chieu) : soSanhChuoi(a.hoTen, b.hoTen);
      }
      case "soLuong": {
        const c = a.tong - b.tong;
        return c ? apChieu(c, chieu) : soSanhChuoi(a.hoTen, b.hoTen);
      }
    }
    return 0;
  });

  const theoMon = new Map<string, MonTongPhat>();
  const dong: DongPhat[] = [];
  for (const n of nguoi) {
    for (const m of n.mon) {
      const t = theoMon.get(m.productId) ?? { ...m, soLuong: 0, nguoi: [] };
      t.soLuong += m.soLuong;
      t.nguoi.push({ khoa: n.khoa, hoTen: n.hoTen, buongGiam: n.buongGiam, soLuong: m.soLuong });
      theoMon.set(m.productId, t);
      dong.push({ khoa: n.khoa, hoTen: n.hoTen, namSinh: n.namSinh, buongGiam: n.buongGiam, mon: m });
    }
  }

  const mon = [...theoMon.values()];
  for (const t of mon) {
    t.nguoi.sort((a, b) => soSanhBuong(a.buongGiam, b.buongGiam) || soSanhChuoi(a.hoTen, b.hoTen));
  }
  mon.sort((a, b) => {
    if (sapXep === "soLuong") {
      const c = a.soLuong - b.soLuong;
      return c ? apChieu(c, chieu) : soSanhChuoi(a.ten, b.ten);
    }
    return apChieu(soSanhChuoi(a.ten, b.ten), chieu);
  });

  dong.sort((a, b) => {
    let c: number;
    if (sapXep === "buong") {
      c =
        soSanhBuong(a.buongGiam, b.buongGiam) ||
        soSanhChuoi(a.hoTen, b.hoTen) ||
        soSanhChuoi(a.mon.ten, b.mon.ten);
    } else if (sapXep === "ten") {
      c = soSanhChuoi(a.hoTen, b.hoTen) || soSanhChuoi(a.mon.ten, b.mon.ten);
    } else if (sapXep === "matHang") {
      c =
        soSanhChuoi(a.mon.ten, b.mon.ten) ||
        soSanhBuong(a.buongGiam, b.buongGiam) ||
        soSanhChuoi(a.hoTen, b.hoTen);
    } else {
      c =
        a.mon.soLuong - b.mon.soLuong ||
        soSanhChuoi(a.mon.ten, b.mon.ten) ||
        soSanhChuoi(a.hoTen, b.hoTen);
    }
    return apChieu(c, chieu);
  });

  return {
    nguoi,
    dong,
    mon,
    tong: {
      soNguoi: nguoi.length,
      soMatHang: mon.length,
      soLuong: mon.reduce((s, m) => s + m.soLuong, 0),
    },
  };
}
