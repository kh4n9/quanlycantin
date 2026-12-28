"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiClient, type BaoCao } from "@/lib/client";
import { dauThang, homNay, khop, luiNgay, ngayVN, so } from "@/lib/format";
import { inBangCheDo } from "@/lib/in-an";
import { DS_KIEU_IN } from "@/lib/mau-in";
import { useStore } from "@/lib/store";
import { conThieu, phieuConThieu } from "@/lib/thieu-hang";
import type { KieuInThieu, LineItem, Order } from "@/lib/types";
import { useDaMount, useNap } from "@/lib/use-nap";
import { HopBuHangLoat, type PhieuBuLoat } from "./hop-bu-hang-loat";
import { HopChiTietPhieu } from "./hop-chi-tiet-phieu";
import { HopThieuHang } from "./hop-thieu-hang";
import { PhieuThieu } from "./in-thieu";
import {
  baoLoi,
  BieuTuong,
  Nut,
  OChon,
  OChonKhoang,
  OKhoangNgay,
  OPhanTrang,
  OTim,
  TheSo,
  Trong,
} from "./ui";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./ui/table";

type KieuXem = "phieu" | "mat_hang";

type DongThieu = {
  order: Order;
  item: LineItem;
  con: number;
};

type NhomPhieu = {
  order: Order;
  dong: DongThieu[];
  tong: number;
};

type NhomMatHang = {
  productId: string;
  ma: string;
  ten: string;
  donViTinh: string;
  conThieu: number;
  soPhieu: number;
  dong: DongThieu[];
};

type MatHangTrongKy = {
  productId: string;
  ma: string;
  ten: string;
  donViTinh: string;
  conThieu: number;
};

const MOI_TRANG = 25;

/** Tập rỗng dùng chung để tránh tạo Set mới mỗi lần render khi chưa chọn phiếu nào. */
const KHONG_CHON: Set<string> = new Set();

/**
 * Màn hình Hàng thiếu.
 *
 * Chỉ lấy những phiếu bán còn nợ hàng can phạm (conThieu > 0) để xử lý bù hàng
 * ngay tại đây, đồng thời gom theo mặt hàng để biết hàng về thì cần bù cho ai.
 * Màn hình dùng quyền riêng: `xem_hang_thieu` để xem/in danh sách, `bu_hang`
 * để bù hàng (kể cả bù hàng hàng loạt); ghi số lượng thiếu vẫn thuộc `sua_phieu`.
 */
export function ManHangThieu({ onSangPhieu }: { onSangPhieu?: () => void }) {
  const { coQuyen, settings } = useStore();
  const duocSua = coQuyen("sua_phieu");
  const duocBu = coQuyen("bu_hang");

  // Để trống cả hai mốc ngày nghĩa là xem toàn bộ các khoản còn thiếu, kể cả
  // phiếu cũ từ tháng trước — hàng nợ không tự hết theo kỳ báo cáo.
  const [tu, setTu] = useState("");
  const [den, setDen] = useState("");
  const [q, setQ] = useState("");
  const [monLoc, setMonLoc] = useState("");
  const [kieuXem, setKieuXem] = useState<KieuXem>("phieu");
  const [ds, setDs] = useState<Order[]>([]);
  const [dangTai, setDangTai] = useState(true);
  const [phieuXuLy, setPhieuXuLy] = useState<Order | null>(null);
  const [phieuChiTiet, setPhieuChiTiet] = useState<Order | null>(null);
  const [kieuIn, setKieuIn] = useState<KieuInThieu>(settings.mauInThieu.kieuIn);
  const [xemTruoc, setXemTruoc] = useState(false);
  // Phiếu đang tích chọn để bù hàng hàng loạt; gắn với khoá bộ lọc để đổi bộ
  // lọc là tự bỏ lựa chọn cũ.
  const [chon, setChon] = useState<{ khoa: string; ids: Set<string> }>({
    khoa: "",
    ids: KHONG_CHON,
  });
  const [dsBuLoat, setDsBuLoat] = useState<PhieuBuLoat[] | null>(null);

  // Chỉ phản hồi của lần tải mới nhất được phép cập nhật màn hình.
  const lanNap = useRef(0);
  // Portal cần document nên chỉ dựng sau khi đã sang phía trình duyệt.
  const daMount = useDaMount();

  const nap = useCallback(async () => {
    const lan = ++lanNap.current;
    setDangTai(true);
    try {
      const thamSo = new URLSearchParams();
      if (tu) thamSo.set("tu", tu);
      if (den) thamSo.set("den", den);
      const kq = await apiClient.orders(thamSo.toString());
      if (lan !== lanNap.current) return;
      setDs(kq.orders);
    } catch (e) {
      if (lan === lanNap.current) baoLoi((e as Error).message);
    } finally {
      if (lan === lanNap.current) setDangTai(false);
    }
  }, [tu, den]);

  useNap(nap);

  /* ------------------------------ Khoảng ngày ------------------------------ */

  const thangTruoc = useMemo(() => {
    const d = new Date();
    const dau = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const cuoi = new Date(d.getFullYear(), d.getMonth(), 0);
    const p = (n: number) => String(n).padStart(2, "0");
    return {
      tu: `${dau.getFullYear()}-${p(dau.getMonth() + 1)}-01`,
      den: `${cuoi.getFullYear()}-${p(cuoi.getMonth() + 1)}-${p(cuoi.getDate())}`,
    };
  }, []);

  const datNhanh = (k: "tatca" | "homnay" | "7ngay" | "thangnay" | "thangtruoc") => {
    const d = new Date();
    if (k === "tatca") {
      setTu("");
      setDen("");
    } else if (k === "homnay") {
      setTu(homNay());
      setDen(homNay());
    } else if (k === "7ngay") {
      setTu(luiNgay(6));
      setDen(homNay());
    } else if (k === "thangnay") {
      setTu(dauThang(d));
      setDen(homNay());
    } else {
      setTu(thangTruoc.tu);
      setDen(thangTruoc.den);
    }
  };

  const preset: "" | "tatca" | "homnay" | "7ngay" | "thangnay" | "thangtruoc" =
    !tu && !den
      ? "tatca"
      : tu === homNay() && den === homNay()
        ? "homnay"
        : tu === luiNgay(6) && den === homNay()
          ? "7ngay"
          : tu === dauThang() && den === homNay()
            ? "thangnay"
            : tu === thangTruoc.tu && den === thangTruoc.den
              ? "thangtruoc"
              : "";

  /* ------------------------------ Dữ liệu lọc ------------------------------ */

  const dsThieu = useMemo(() => ds.filter((o) => phieuConThieu(o) > 0), [ds]);

  /** Các mặt hàng đang thiếu trong khoảng ngày, dùng cho ô lọc món. */
  const matHangTrongKy = useMemo((): MatHangTrongKy[] => {
    const m = new Map<string, MatHangTrongKy>();
    for (const o of dsThieu) {
      for (const i of o.items) {
        const con = conThieu(i);
        if (con <= 0) continue;
        const cu = m.get(i.productId);
        if (cu) cu.conThieu += con;
        else
          m.set(i.productId, {
            productId: i.productId,
            ma: i.ma,
            ten: i.ten,
            donViTinh: i.donViTinh,
            conThieu: con,
          });
      }
    }
    return [...m.values()].sort((a, b) => a.ten.localeCompare(b.ten, "vi"));
  }, [dsThieu]);

  const monDung = monLoc && matHangTrongKy.some((m) => m.productId === monLoc) ? monLoc : "";

  // Gõ tìm kiếm thì lọc theo giá trị trì hoãn để ô nhập vẫn mượt.
  const qDung = useDeferredValue(q);

  const { dsPhieu, dsMatHang, cacDong } = useMemo(() => {
    const qTrim = qDung.trim();
    const dsLoc = dsThieu.filter((o) => {
      if (!qTrim) return true;
      if (
        khop(o.soPhieu, qTrim) ||
        khop(o.hoTen, qTrim) ||
        khop(o.buongGiam, qTrim) ||
        String(o.soThuTu ?? "") === qTrim
      ) {
        return true;
      }
      return o.items.some(
        (i) => conThieu(i) > 0 && (khop(i.ten, qTrim) || khop(i.ma, qTrim)),
      );
    });

    const theoPhieu = new Map<string, NhomPhieu>();
    const theoMon = new Map<string, NhomMatHang>();
    const dongLoc: DongThieu[] = [];

    for (const o of dsLoc) {
      let nhomPhieu: NhomPhieu | undefined;
      for (const i of o.items) {
        const con = conThieu(i);
        if (con <= 0) continue;
        if (monDung && i.productId !== monDung) continue;

        const dong: DongThieu = { order: o, item: i, con };
        dongLoc.push(dong);

        if (!nhomPhieu) {
          nhomPhieu = { order: o, dong: [], tong: 0 };
          theoPhieu.set(o.id, nhomPhieu);
        }
        nhomPhieu.dong.push(dong);
        nhomPhieu.tong += con;

        const mh = theoMon.get(i.productId);
        if (mh) {
          mh.conThieu += con;
          mh.soPhieu += 1;
          mh.dong.push(dong);
        } else {
          theoMon.set(i.productId, {
            productId: i.productId,
            ma: i.ma,
            ten: i.ten,
            donViTinh: i.donViTinh,
            conThieu: con,
            soPhieu: 1,
            dong: [dong],
          });
        }
      }
    }

    return {
      dsPhieu: [...theoPhieu.values()],
      dsMatHang: [...theoMon.values()].sort(
        (a, b) => b.conThieu - a.conThieu || a.ten.localeCompare(b.ten, "vi"),
      ),
      cacDong: dongLoc,
    };
  }, [dsThieu, qDung, monDung]);

  const tong = useMemo(
    () => ({
      soPhieu: dsPhieu.length,
      soMatHang: dsMatHang.length,
      soLuong: cacDong.reduce((s, d) => s + d.con, 0),
    }),
    [dsPhieu.length, dsMatHang.length, cacDong],
  );

  /* ------------------------------ Chọn hàng loạt ------------------------------ */

  const khoaChon = [tu, den, qDung, monDung].join("|");
  const daChon = chon.khoa === khoaChon ? chon.ids : KHONG_CHON;
  const phieuDangChon = useMemo(
    () => dsPhieu.filter((nh) => daChon.has(nh.order.id)),
    [dsPhieu, daChon],
  );
  const tongDangChon = useMemo(
    () => ({
      soPhieu: phieuDangChon.length,
      soLuong: phieuDangChon.reduce((s, nh) => s + nh.tong, 0),
    }),
    [phieuDangChon],
  );

  const datChon = useCallback(
    (capNhat: (cu: Set<string>) => Set<string>) => {
      setChon((cu) => ({
        khoa: khoaChon,
        ids: capNhat(cu.khoa === khoaChon ? cu.ids : KHONG_CHON),
      }));
    },
    [khoaChon],
  );

  const doiChon = (id: string) => {
    datChon((cu) => {
      const moi = new Set(cu);
      if (moi.has(id)) moi.delete(id);
      else moi.add(id);
      return moi;
    });
  };

  const chonTatCa = () =>
    setChon({ khoa: khoaChon, ids: new Set(dsPhieu.map((nh) => nh.order.id)) });

  const boChon = () => setChon({ khoa: khoaChon, ids: KHONG_CHON });

  /* ------------------------------ Phân trang ------------------------------ */

  const dsDangXem = kieuXem === "phieu" ? dsPhieu : dsMatHang;
  const locKhoa = [tu, den, qDung, monDung, kieuXem].join("|");
  const [trangChon, setTrangChon] = useState({ khoa: locKhoa, trang: 1 });
  const trang = trangChon.khoa === locKhoa ? trangChon.trang : 1;
  const datTrang = (t: number) => setTrangChon({ khoa: locKhoa, trang: t });
  const soTrang = Math.max(1, Math.ceil(dsDangXem.length / MOI_TRANG));
  const trangHien = Math.min(trang, soTrang);
  const phieuTrang = dsPhieu.slice((trangHien - 1) * MOI_TRANG, trangHien * MOI_TRANG);
  const matHangTrang = dsMatHang.slice((trangHien - 1) * MOI_TRANG, trangHien * MOI_TRANG);

  const tatCaTrenTrang = phieuTrang.length > 0 && phieuTrang.every((nh) => daChon.has(nh.order.id));
  const motPhanTrenTrang = phieuTrang.some((nh) => daChon.has(nh.order.id)) && !tatCaTrenTrang;

  const chonTrang = () => {
    datChon((cu) => {
      const moi = new Set(cu);
      if (tatCaTrenTrang) {
        for (const nh of phieuTrang) moi.delete(nh.order.id);
      } else {
        for (const nh of phieuTrang) moi.add(nh.order.id);
      }
      return moi;
    });
  };

  /* ------------------------------ Cập nhật dữ liệu ------------------------------ */

  const capNhatPhieu = useCallback(
    (o: Order) => {
      setDs((cu) => cu.map((x) => (x.id === o.id ? o : x)));
      setPhieuXuLy((cu) => (cu && cu.id === o.id ? o : cu));
      setPhieuChiTiet((cu) => (cu && cu.id === o.id ? o : cu));
      // Phiếu đã bù đủ thì bỏ khỏi lựa chọn hàng loạt
      if (phieuConThieu(o) <= 0) {
        setChon((cu) =>
          cu.khoa === khoaChon && cu.ids.has(o.id)
            ? { khoa: cu.khoa, ids: new Set([...cu.ids].filter((id) => id !== o.id)) }
            : cu,
        );
      }
    },
    [khoaChon],
  );

  const locTheoMon = (productId: string) => {
    setMonLoc(productId);
    setKieuXem("phieu");
  };

  /** Mở hộp bù hàng hàng loạt cho các nhóm phiếu đang chọn/hiển thị. */
  const moBuLoatPhieu = (dsNhom: NhomPhieu[]) => {
    if (dsNhom.length === 0) return;
    setDsBuLoat(
      dsNhom.map((nh) => ({
        order: nh.order,
        dong: nh.dong.map((d) => ({ item: d.item, con: d.con })),
      })),
    );
  };

  /** Bù hàng loạt mọi phiếu còn thiếu một mặt hàng (chỉ món đó). */
  const moBuLoatMatHang = (h: NhomMatHang) => {
    const theoPhieu = new Map<string, PhieuBuLoat>();
    for (const d of h.dong) {
      let p = theoPhieu.get(d.order.id);
      if (!p) {
        p = { order: d.order, dong: [] };
        theoPhieu.set(d.order.id, p);
      }
      p.dong.push({ item: d.item, con: d.con });
    }
    if (theoPhieu.size > 0) setDsBuLoat([...theoPhieu.values()]);
  };

  /* ------------------------------ Dữ liệu in ------------------------------ */

  /**
   * Dựng bản báo cáo tối thiểu từ đúng danh sách đang lọc để dùng chung mẫu in
   * hàng thiếu: bản in vì vậy cũng theo từ khoá và mặt hàng đang chọn.
   */
  const baoCaoIn = useMemo<BaoCao | null>(() => {
    if (cacDong.length === 0) return null;

    const thieuTheoPhieu = cacDong
      .map(({ order: o, item: i, con }) => ({
        id: o.id,
        buongGiam: o.buongGiam || "",
        soPhieu: o.soPhieu,
        ngay: o.ngay,
        hoTen: o.hoTen,
        ma: i.ma,
        ten: i.ten,
        donViTinh: i.donViTinh,
        conThieu: con,
        ghiChu: o.ghiChu || "",
      }))
      // Buồng để trống xếp cuối; so sánh kiểu số để B2 đứng trước B12
      .sort((a, b) => {
        if (!a.buongGiam && b.buongGiam) return 1;
        if (a.buongGiam && !b.buongGiam) return -1;
        const theoBuong = a.buongGiam.localeCompare(b.buongGiam, "vi", { numeric: true });
        if (theoBuong !== 0) return theoBuong;
        return a.soPhieu.localeCompare(b.soPhieu, "vi", { numeric: true });
      });

    const soPhieuThieu = dsPhieu.length;
    const tongLuongThieu = cacDong.reduce((s, d) => s + d.con, 0);

    return {
      tongQuan: {
        doanhThu: 0,
        soPhieu: soPhieuThieu,
        soMatHang: dsMatHang.length,
        soLuongHang: 0,
        soCanPham: 0,
        soPhieuThieu,
        tongLuongThieu,
        coDungTien: false,
      },
      soSanh: null,
      thieuTheoPhieu,
      hangThieu: dsMatHang.map((h) => ({
        productId: h.productId,
        ma: h.ma,
        ten: h.ten,
        donViTinh: h.donViTinh,
        conThieu: h.conThieu,
        phieu: h.dong
          .map((d) => ({
            id: d.order.id,
            soPhieu: d.order.soPhieu,
            ngay: d.order.ngay,
            hoTen: d.order.hoTen,
            buongGiam: d.order.buongGiam || "",
            conThieu: d.con,
          }))
          .sort((a, b) => a.ngay.localeCompare(b.ngay)),
      })),
      theoNgay: [],
      theoHang: [],
      theoCanPham: [],
    };
  }, [cacDong, dsPhieu.length, dsMatHang]);

  const ngayIn = useMemo(() => {
    if (tu && den) return { tu, den };
    const dsNgay = cacDong
      .map((d) => d.order.ngay)
      .filter(Boolean)
      .sort();
    return {
      tu: tu || dsNgay[0] || homNay(),
      den: den || dsNgay[dsNgay.length - 1] || homNay(),
    };
  }, [tu, den, cacDong]);

  const inDanhSachThieu = () => {
    if (!baoCaoIn) return;
    inBangCheDo("in-thieu");
  };

  const chuaCoDuLieu = dangTai && ds.length === 0;
  const kieuInMoTa = DS_KIEU_IN.find((k) => k.khoa === kieuIn)?.moTa;

  return (
    <div className="flex flex-col gap-3">
      {/* --- Bộ lọc --- */}
      <div className="rounded-lg border border-ke bg-giay-cao px-3.5 py-3 shadow-the">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-serif text-[15px] font-semibold tracking-[-0.01em] text-muc">Hàng thiếu</span>
          <OChonKhoang
            giaTri={preset}
            onDoi={datNhanh}
            chon={[
              { khoa: "tatca", nhan: "Tất cả" },
              { khoa: "homnay", nhan: "Hôm nay" },
              { khoa: "7ngay", nhan: "7 ngày" },
              { khoa: "thangnay", nhan: "Tháng này" },
              { khoa: "thangtruoc", nhan: "Tháng trước" },
            ]}
          />
          <OKhoangNgay tu={tu} den={den} onTu={setTu} onDen={setDen} nhan="Khoảng ngày hàng thiếu" />
          <OTim
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm phiếu, can phạm, buồng, mặt hàng…"
            aria-label="Tìm phiếu còn thiếu hàng"
            className="min-w-56 flex-1"
          />
          <OChon
            value={monDung}
            onChange={(e) => setMonLoc(e.target.value)}
            aria-label="Lọc theo mặt hàng còn thiếu"
            className="h-9 w-52 border-ke-dam bg-white px-2 text-[13px] text-muc shadow-xs focus:border-muc focus:ring-2 focus:ring-muc/20"
          >
            <option value="">Tất cả mặt hàng</option>
            {matHangTrongKy.map((m) => (
              <option key={m.productId} value={m.productId}>
                {m.ten} ({so(m.conThieu)})
              </option>
            ))}
          </OChon>
        </div>
        <p className="mt-2 font-mono text-[10px] tracking-[0.02em] text-muc-mo">
          Để trống cả hai ô ngày để xem mọi khoản còn thiếu từ các tháng trước.
        </p>
      </div>

      {/* --- Số liệu nhanh --- */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TheSo
          nhan="Phiếu còn thiếu"
          giaTri={chuaCoDuLieu ? "…" : so(tong.soPhieu)}
          phu={chuaCoDuLieu ? "Đang tải…" : "Cần bù hàng cho can phạm"}
          icon="phieu"
          sac="moc"
        />
        <TheSo
          nhan="Mặt hàng còn thiếu"
          giaTri={chuaCoDuLieu ? "…" : so(tong.soMatHang)}
          phu={chuaCoDuLieu ? "Đang tải…" : "Gom theo từng loại hàng"}
          icon="kho"
          sac="moc"
        />
        <TheSo
          nhan="Tổng lượng còn thiếu"
          giaTri={chuaCoDuLieu ? "…" : so(tong.soLuong)}
          phu={chuaCoDuLieu ? "Đang tải…" : "Tính theo đơn vị từng món"}
          icon="canh"
          sac="moc"
        />
      </div>

      {/* --- Danh sách --- */}
      <div className="overflow-hidden rounded-lg border border-ke bg-giay-cao shadow-the">
        <div className="khia flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-dashed border-ke bg-giay px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-0.5 rounded-md border border-ke-dam bg-white p-0.5 shadow-xs">
              {(
                [
                  ["phieu", `Theo phiếu (${so(dsPhieu.length)})`],
                  ["mat_hang", `Theo mặt hàng (${so(dsMatHang.length)})`],
                ] as const
              ).map(([k, nhan]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKieuXem(k)}
                  aria-pressed={kieuXem === k}
                  className={`rounded-sm px-2.5 py-1.5 font-mono text-[10.5px] font-medium tracking-[0.04em] uppercase transition-colors ${
                    kieuXem === k
                      ? "bg-muc text-giay-cao"
                      : "text-muc-nhat hover:bg-giay hover:text-muc"
                  }`}
                >
                  {nhan}
                </button>
              ))}
            </div>
            <span className="font-mono text-[10px] tracking-[0.03em] text-muc-mo uppercase">
              {dangTai ? "Đang tải…" : `${so(tong.soPhieu)} phiếu · ${so(tong.soLuong)} đơn vị`}
            </span>
            {duocBu && kieuXem === "phieu" && dsPhieu.length > 0 && (
              <button
                type="button"
                onClick={phieuDangChon.length === dsPhieu.length ? boChon : chonTatCa}
                className="rounded-md border border-ke-dam bg-white px-2 py-1 text-[11.5px] font-medium text-muc-nhat shadow-xs transition hover:border-muc/40 hover:text-muc"
              >
                {phieuDangChon.length === dsPhieu.length
                  ? "Bỏ chọn tất cả"
                  : `Chọn tất cả ${so(dsPhieu.length)} phiếu`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="hidden text-[12px] text-muc-nhat sm:inline" htmlFor="kieu-in-thieu">
              Kiểu in
            </label>
            <OChon
              id="kieu-in-thieu"
              value={kieuIn}
              onChange={(e) => setKieuIn(e.target.value as KieuInThieu)}
              aria-label="Kiểu in danh sách hàng thiếu"
              title={kieuInMoTa}
              className="h-8 w-fit rounded-md border-ke-dam bg-giay-cao px-2 text-[13px] shadow-xs focus:border-muc/60"
            >
              {DS_KIEU_IN.map((k) => (
                <option key={k.khoa} value={k.khoa}>
                  {k.nhan}
                </option>
              ))}
            </OChon>
            <Nut co="sm" onClick={() => setXemTruoc(true)} disabled={!baoCaoIn} title="Xem trước rồi mới in">
              Xem trước
            </Nut>
            <Nut
              co="sm"
              kieu="chinh"
              onClick={inDanhSachThieu}
              disabled={!baoCaoIn}
              title="In danh sách hàng còn thiếu đang lọc"
            >
              <BieuTuong ten="in" className="h-4 w-4" /> In danh sách
            </Nut>
          </div>
        </div>

        {baoCaoIn && (
          <div className="border-b border-ke/70 bg-giay/60 px-3.5 py-1.5 font-mono text-[10px] tracking-[0.03em] text-muc-nhat">
            {kieuXem === "phieu"
              ? duocBu
                ? "Bấm vào phiếu để mở chi tiết; tích chọn nhiều phiếu để bù hàng hàng loạt."
                : "Bấm vào phiếu để mở chi tiết và xem các món còn thiếu."
              : duocBu
                ? "Bấm vào mặt hàng để xem các phiếu cần bù, hoặc bấm “Bù hết” để bù hàng loạt món đó."
                : "Bấm vào mặt hàng để chuyển sang danh sách phiếu cần bù món đó."}
            {kieuInMoTa ? ` Kiểu in: ${kieuInMoTa.charAt(0).toLowerCase()}${kieuInMoTa.slice(1)}.` : ""}
          </div>
        )}

        {duocBu && phieuDangChon.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ke bg-moc-nhat/50 px-3.5 py-2">
            <span className="text-[12.5px] font-semibold text-muc">
              Đã chọn {so(tongDangChon.soPhieu)} phiếu
            </span>
            <span className="font-mono text-[10.5px] tracking-[0.01em] text-muc-nhat">
              Còn thiếu {so(tongDangChon.soLuong)} đơn vị
            </span>
            <button
              type="button"
              onClick={boChon}
              className="text-[12px] text-muc-nhat underline-offset-2 hover:text-muc hover:underline"
            >
              Bỏ chọn
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {phieuDangChon.length < dsPhieu.length && (
                <button
                  type="button"
                  onClick={chonTatCa}
                  className="text-[12px] text-muc-nhat underline-offset-2 hover:text-muc hover:underline"
                >
                  Chọn tất cả {so(dsPhieu.length)} phiếu
                </button>
              )}
              <Nut
                co="sm"
                kieu="chinh"
                onClick={() => moBuLoatPhieu(phieuDangChon)}
                title="Mở hộp bù hàng cho các phiếu đã chọn"
              >
                <BieuTuong ten="canh" className="h-3.5 w-3.5" /> Bù hàng hàng loạt ({so(phieuDangChon.length)})
              </Nut>
            </div>
          </div>
        )}

        {chuaCoDuLieu ? (
          <Trong tieuDe="Đang tải danh sách hàng thiếu…" moTa="Đang đọc các phiếu bán còn nợ hàng." />
        ) : ds.length === 0 ? (
          <Trong
            icon="phieu"
            tieuDe="Không có phiếu bán nào trong khoảng ngày này"
            moTa="Chọn khoảng ngày khác hoặc chọn “Tất cả” để xem các phiếu cũ hơn."
          />
        ) : dsThieu.length === 0 ? (
          <Trong
            icon="check"
            tieuDe="Không còn hàng thiếu"
            moTa="Tất cả phiếu bán trong khoảng ngày này đã được giao đủ hàng."
            hanhDong={
              onSangPhieu ? (
                <Nut onClick={onSangPhieu}>
                  <BieuTuong ten="phieu" className="h-4 w-4" /> Mở sổ phiếu bán
                </Nut>
              ) : undefined
            }
          />
        ) : dsPhieu.length === 0 ? (
          <Trong
            icon="tim"
            tieuDe="Không có phiếu nào khớp bộ lọc"
            moTa="Thử xoá từ khoá tìm kiếm hoặc chọn mặt hàng khác."
          />
        ) : kieuXem === "phieu" ? (
          <>
            <div className="mem-cuon max-h-[calc(100vh-380px)] min-h-[260px] overflow-auto">
              <Table className="w-full min-w-[980px] border-collapse text-sm">
                <TableHeader className="sticky top-0 z-10 bg-giay/95 font-mono text-[10px] tracking-[0.08em] text-muc-mo uppercase backdrop-blur">
                  <TableRow className="[&>th]:border-b [&>th]:border-ke [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
                    {duocBu && (
                      <TableHead className="w-10 text-center">
                        <OTich
                          checked={tatCaTrenTrang}
                          indeterminate={motPhanTrenTrang}
                          onChange={chonTrang}
                          ariaLabel="Chọn tất cả phiếu trên trang"
                        />
                      </TableHead>
                    )}
                    <TableHead className="w-40">Số phiếu</TableHead>
                    <TableHead className="w-28">Ngày</TableHead>
                    <TableHead className="w-48">Can phạm</TableHead>
                    <TableHead className="w-24">Buồng giam</TableHead>
                    <TableHead>Hàng còn thiếu</TableHead>
                    <TableHead className="w-28 text-right">Còn thiếu</TableHead>
                    <TableHead className="w-32" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {phieuTrang.map((nh) => {
                    const dangChon = daChon.has(nh.order.id);
                    return (
                    <TableRow
                      key={nh.order.id}
                      onClick={() => setPhieuChiTiet(nh.order)}
                      title="Bấm để xem chi tiết phiếu, bù hàng hoặc chỉnh sửa"
                      className={`cursor-pointer align-top [&>td]:border-b [&>td]:border-ke/60 [&>td]:px-3 [&>td]:py-2.5 ${
                        dangChon ? "bg-moc-nhat/50" : "hover:bg-giay/70"
                      }`}
                    >
                      {duocBu && (
                        <TableCell onClick={(e) => e.stopPropagation()} className="text-center">
                          <OTich
                            checked={dangChon}
                            onChange={() => doiChon(nh.order.id)}
                            ariaLabel={`Chọn phiếu ${nh.order.soPhieu}`}
                          />
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="so text-[11.5px] font-medium text-muc">{nh.order.soPhieu}</div>
                        {nh.order.soThuTu > 0 && (
                          <div className="mt-0.5 font-mono text-[9.5px] tracking-[0.03em] text-muc-mo uppercase">
                            STT {nh.order.soThuTu}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-[13px] text-muc-nhat">{ngayVN(nh.order.ngay)}</TableCell>
                      <TableCell>
                        <div className="font-semibold text-muc">{nh.order.hoTen}</div>
                        <div className="text-[11px] text-muc-mo">
                          {nh.order.namSinh ? `SN ${nh.order.namSinh}` : "Chưa rõ năm sinh"}
                        </div>
                      </TableCell>
                      <TableCell className="text-[13px] text-muc-nhat">{nh.order.buongGiam || "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          {nh.dong.map((d) => (
                            <div
                              key={`${nh.order.id}-${d.item.productId}`}
                              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                            >
                              <span className="min-w-0 text-[12.5px] text-muc">
                                <span className="font-medium">{d.item.ten}</span>
                                {d.item.ma && (
                                  <span className="ml-1.5 font-mono text-[10px] text-muc-mo">{d.item.ma}</span>
                                )}
                              </span>
                              <span className="so shrink-0 text-[11.5px] font-semibold text-moc">
                                {so(d.con)} {d.item.donViTinh}
                              </span>
                            </div>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="so inline-block rounded-sm border border-moc/30 bg-moc-nhat px-2 py-0.5 text-[12.5px] font-semibold text-moc">
                          {so(nh.tong)}
                        </span>
                        <div className="mt-0.5 font-mono text-[9px] tracking-[0.04em] text-muc-mo uppercase">
                          đơn vị
                        </div>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()} className="text-right">
                        {duocBu ? (
                          <Nut
                            co="sm"
                            kieu="chinh"
                            onClick={() => setPhieuXuLy(nh.order)}
                            title="Ghi nhận bù hàng hoặc chỉnh số lượng thiếu"
                          >
                            <BieuTuong ten="canh" className="h-3.5 w-3.5" /> Bù hàng
                          </Nut>
                        ) : (
                          <Nut co="sm" kieu="mo" onClick={() => setPhieuChiTiet(nh.order)}>
                            Chi tiết
                          </Nut>
                        )}
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter className="sticky bottom-0 bg-giay/95 backdrop-blur">
                  <TableRow className="[&>td]:border-t [&>td]:border-ke [&>td]:px-3 [&>td]:py-2.5">
                    <TableCell colSpan={duocBu ? 6 : 5} className="text-[12px] font-medium text-muc-nhat">
                      {soTrang > 1 ? `Trang ${so(trangHien)}/${so(soTrang)} · ` : ""}
                      Tổng {so(dsPhieu.length)} phiếu · {so(dsMatHang.length)} mặt hàng còn thiếu
                    </TableCell>
                    <TableCell className="so text-right text-[15px] font-semibold whitespace-nowrap text-moc">
                      {so(tong.soLuong)} đơn vị
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
            <OPhanTrang
              trang={trangHien}
              soTrang={soTrang}
              tong={dsPhieu.length}
              onTrang={datTrang}
              nhan="phiếu"
            />
          </>
        ) : (
          <>
            <div className="mem-cuon max-h-[calc(100vh-380px)] min-h-[260px] overflow-auto">
              <Table className="w-full min-w-[960px] border-collapse text-sm">
                <TableHeader className="sticky top-0 z-10 bg-giay/95 font-mono text-[10px] tracking-[0.08em] text-muc-mo uppercase backdrop-blur">
                  <TableRow className="[&>th]:border-b [&>th]:border-ke [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead>Mặt hàng</TableHead>
                    <TableHead className="w-16 text-center">ĐVT</TableHead>
                    <TableHead className="w-20 text-center">Số phiếu</TableHead>
                    <TableHead>Can phạm cần bù</TableHead>
                    <TableHead className="w-24 text-right">Còn thiếu</TableHead>
                    <TableHead className="w-36" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matHangTrang.map((h, idx) => (
                    <TableRow
                      key={h.productId}
                      onClick={() => locTheoMon(h.productId)}
                      title={`Bấm để xem các phiếu cần bù ${h.ten}`}
                      className="cursor-pointer align-top [&>td]:border-b [&>td]:border-ke/60 [&>td]:px-3 [&>td]:py-2.5 hover:bg-giay/70"
                    >
                      <TableCell className="text-center font-mono text-[10.5px] text-muc-mo">
                        {(trangHien - 1) * MOI_TRANG + idx + 1}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-muc">{h.ten}</div>
                        {h.ma && <div className="font-mono text-[10px] tracking-[0.01em] text-muc-mo">{h.ma}</div>}
                      </TableCell>
                      <TableCell className="text-center text-[12.5px] text-muc-nhat">{h.donViTinh}</TableCell>
                      <TableCell className="so text-center text-[12.5px] text-muc-nhat">{so(h.soPhieu)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-x-2 gap-y-1 text-[11.5px] text-muc-nhat">
                          {h.dong.slice(0, 4).map((d) => (
                            <span key={d.order.id} className="whitespace-nowrap">
                              <span className="font-mono text-[10px] text-muc-mo">
                                {d.order.buongGiam || "—"}
                              </span>{" "}
                              <span className="text-muc">{d.order.hoTen}</span>{" "}
                              <span className="so font-semibold text-moc">×{so(d.con)}</span>
                            </span>
                          ))}
                          {h.dong.length > 4 && (
                            <span className="text-muc-mo">+{so(h.dong.length - 4)} phiếu khác</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="so text-right text-[13px] font-semibold text-moc">
                        {so(h.conThieu)}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()} className="text-right">
                        {duocBu ? (
                          <Nut
                            co="sm"
                            kieu="mo"
                            onClick={() => moBuLoatMatHang(h)}
                            title={`Bù hàng loạt cho ${so(h.soPhieu)} phiếu còn thiếu ${h.ten}`}
                          >
                            <BieuTuong ten="canh" className="h-3.5 w-3.5" /> Bù hết ({so(h.soPhieu)})
                          </Nut>
                        ) : (
                          <Nut co="sm" kieu="mo" onClick={() => locTheoMon(h.productId)}>
                            <BieuTuong ten="xem" className="h-3.5 w-3.5" /> Xem phiếu
                          </Nut>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter className="sticky bottom-0 bg-giay/95 backdrop-blur">
                  <TableRow className="[&>td]:border-t [&>td]:border-ke [&>td]:px-3 [&>td]:py-2.5">
                    <TableCell colSpan={5} className="text-[12px] font-medium text-muc-nhat">
                      {soTrang > 1 ? `Trang ${so(trangHien)}/${so(soTrang)} · ` : ""}
                      Tổng {so(dsMatHang.length)} mặt hàng · {so(dsPhieu.length)} phiếu liên quan
                    </TableCell>
                    <TableCell className="so text-right text-[15px] font-semibold whitespace-nowrap text-moc">
                      {so(tong.soLuong)} đơn vị
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
            <OPhanTrang
              trang={trangHien}
              soTrang={soTrang}
              tong={dsMatHang.length}
              onTrang={datTrang}
              nhan="mặt hàng"
            />
          </>
        )}
      </div>

      {/* Hộp xử lý hàng thiếu: ghi bù hoặc sửa số lượng thiếu cho một phiếu */}
      {phieuXuLy && (
        <HopThieuHang
          key={phieuXuLy.id}
          phieu={phieuXuLy}
          dong={() => setPhieuXuLy(null)}
          onLuu={capNhatPhieu}
          choPhepBu={duocBu}
          choPhepSuaThieu={duocSua}
        />
      )}

      {/* Hộp bù hàng hàng loạt cho nhiều phiếu đã chọn */}
      {dsBuLoat && (
        <HopBuHangLoat
          ds={dsBuLoat}
          dong={() => setDsBuLoat(null)}
          onLuu={capNhatPhieu}
          onXong={boChon}
        />
      )}

      {/* Hộp chi tiết phiếu dùng chung: xem đầy đủ, bù hàng hoặc sửa phiếu */}
      {phieuChiTiet && (
        <HopChiTietPhieu
          key={phieuChiTiet.id}
          orderId={phieuChiTiet.id}
          banDau={phieuChiTiet}
          onDong={() => setPhieuChiTiet(null)}
          onThayDoi={capNhatPhieu}
        />
      )}

      {/* Bản in nằm ngoài khung ứng dụng; CSS chỉ hiện nó khi thân trang mang class "in-thieu" */}
      {daMount &&
        createPortal(
          <div id="print-thieu">
            {baoCaoIn && (
              <PhieuThieu
                du={baoCaoIn}
                settings={settings}
                tu={ngayIn.tu}
                den={ngayIn.den}
                kieuIn={kieuIn}
                mau={settings.mauInThieu}
              />
            )}
          </div>,
          document.body,
        )}

      {/* Xem trước danh sách hàng thiếu trước khi in */}
      {xemTruoc && baoCaoIn && (
        <div className="khong-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-muc/45 p-4 pt-10">
          <div className="hop-noi w-full max-w-4xl rounded-lg border border-ke bg-white shadow-noi">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ke px-4 py-3">
              <div>
                <h3 className="font-serif text-[15px] font-semibold text-muc">Xem trước danh sách hàng thiếu</h3>
                <p className="font-mono text-[10px] tracking-[0.02em] text-muc-mo">
                  {DS_KIEU_IN.find((k) => k.khoa === kieuIn)?.nhan} · {so(tong.soPhieu)} phiếu ·{" "}
                  {so(tong.soLuong)} đơn vị — mẫu in sửa trong Cài đặt
                </p>
              </div>
              <div className="flex gap-2">
                <Nut co="sm" onClick={() => setXemTruoc(false)}>
                  Đóng
                </Nut>
                <Nut
                  co="sm"
                  kieu="chinh"
                  onClick={() => {
                    setXemTruoc(false);
                    inDanhSachThieu();
                  }}
                >
                  <BieuTuong ten="in" className="h-4 w-4" /> In
                </Nut>
              </div>
            </header>
            <div className="mem-cuon max-h-[76vh] overflow-auto p-6">
              <PhieuThieu
                du={baoCaoIn}
                settings={settings}
                tu={ngayIn.tu}
                den={ngayIn.den}
                kieuIn={kieuIn}
                mau={settings.mauInThieu}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Ô tích 3 trạng thái ------------------------------ */

/** Ô tích có trạng thái "chọn một phần" — dùng cho ô chọn cả trang phiếu. */
function OTich({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={ariaLabel}
      className="h-4 w-4 shrink-0 cursor-pointer accent-muc"
    />
  );
}
