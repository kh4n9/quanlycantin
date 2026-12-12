"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiClient, type BaoCao } from "@/lib/client";
import { homNay, so } from "@/lib/format";
import {
  DS_KIEU_PHAT,
  DS_SAP_XEP_PHAT,
  dungPhat,
  sapXepHopLe,
  type DanhSachPhat,
  type KieuDanhSachPhat,
  type SapXepPhat,
} from "@/lib/phat-hang";
import { useStore } from "@/lib/store";
import { useDaMount, useNap } from "@/lib/use-nap";
import { PhieuPhat } from "./in-phat";
import {
  baoLoi,
  BieuTuong,
  LOP_TIEU_DE_BANG,
  Nut,
  OChon,
  OChonKhoang,
  OKhoangNgay,
  ONhan,
  OText,
  The,
  Trong,
} from "./ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

type HangBaoCao = BaoCao["theoHang"][number];
type NhomHang = { nhom: string; sanPham: HangBaoCao[] };

function dauThang(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function luiNgay(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Màn hình Phát hàng.
 *
 * Lấy số liệu báo cáo của một khoảng ngày, cho tích chọn những mặt hàng sẽ phát,
 * rồi in danh sách khổ A4: bảng tổng hợp để soạn hàng và danh sách can phạm kèm
 * ô ký nhận. Dùng chung quyền với màn Báo cáo.
 */
export function ManPhatHang() {
  const { settings } = useStore();
  const [tu, setTu] = useState(dauThang());
  const [den, setDen] = useState(homNay());
  const [du, setDu] = useState<BaoCao | null>(null);
  const [dangTai, setDangTai] = useState(true);
  /** productId → nhóm hàng, để gom danh sách theo loại */
  const [nhomTheoId, setNhomTheoId] = useState<Map<string, string>>(new Map());
  /** Những mặt hàng người dùng đã bỏ tích; rỗng nghĩa là chọn tất cả */
  const [boChon, setBoChon] = useState<Set<string>>(new Set());

  const [kieu, setKieu] = useState<KieuDanhSachPhat>("theo_nguoi");
  const [sapXep, setSapXep] = useState<SapXepPhat>("buong");
  const [chieu, setChieu] = useState<1 | -1>(1);
  const [kemTongHop, setKemTongHop] = useState(true);
  const [tieuDe, setTieuDe] = useState("Danh sách phát hàng");
  const [ghiChu, setGhiChu] = useState("");
  const [xemTruoc, setXemTruoc] = useState(false);

  // Chỉ phản hồi của lần tải mới nhất được phép cập nhật màn hình.
  const lanNap = useRef(0);
  const daMount = useDaMount();

  /* ------------------------------ Nạp dữ liệu ------------------------------ */

  const napNhomHang = useCallback(async () => {
    try {
      const kq = await apiClient.products();
      setNhomTheoId(new Map(kq.products.map((p) => [p.id, p.nhom])));
    } catch {
      // Báo cáo vẫn có tên hàng; thiếu nhóm thì mọi thứ vào "Khác", không chặn màn hình.
    }
  }, []);
  useNap(napNhomHang);

  const nap = useCallback(async () => {
    const lan = ++lanNap.current;
    setDangTai(true);
    try {
      const kq = await apiClient.baoCao(tu, den);
      if (lan === lanNap.current) setDu(kq);
    } catch (e) {
      if (lan === lanNap.current) baoLoi((e as Error).message);
    } finally {
      if (lan === lanNap.current) setDangTai(false);
    }
  }, [tu, den]);
  useNap(nap);

  const datNhanh = (k: "homnay" | "7ngay" | "thangnay" | "thangtruoc") => {
    const d = new Date();
    if (k === "homnay") {
      setTu(homNay());
      setDen(homNay());
    } else if (k === "7ngay") {
      setTu(luiNgay(6));
      setDen(homNay());
    } else if (k === "thangnay") {
      setTu(dauThang(d));
      setDen(homNay());
    } else {
      const truoc = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const cuoi = new Date(d.getFullYear(), d.getMonth(), 0);
      const p = (n: number) => String(n).padStart(2, "0");
      setTu(`${truoc.getFullYear()}-${p(truoc.getMonth() + 1)}-01`);
      setDen(`${cuoi.getFullYear()}-${p(cuoi.getMonth() + 1)}-${p(cuoi.getDate())}`);
    }
  };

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
  const preset: "" | "homnay" | "7ngay" | "thangnay" | "thangtruoc" =
    tu === homNay() && den === homNay()
      ? "homnay"
      : tu === luiNgay(6) && den === homNay()
        ? "7ngay"
        : tu === dauThang() && den === homNay()
          ? "thangnay"
          : tu === thangTruoc.tu && den === thangTruoc.den
            ? "thangtruoc"
            : "";

  /* ------------------------------ Chọn mặt hàng ------------------------------ */

  const dsHang = du?.theoHang ?? [];

  const nhomHop = useMemo((): NhomHang[] => {
    const m = new Map<string, NhomHang>();
    for (const h of du?.theoHang ?? []) {
      const nhom = nhomTheoId.get(h.productId) ?? "Khác";
      const g = m.get(nhom) ?? { nhom, sanPham: [] };
      g.sanPham.push(h);
      m.set(nhom, g);
    }
    return [...m.values()]
      .map((g) => ({
        ...g,
        sanPham: [...g.sanPham].sort((a, b) => a.ten.localeCompare(b.ten, "vi")),
      }))
      .sort((a, b) => a.nhom.localeCompare(b.nhom, "vi"));
  }, [du, nhomTheoId]);

  const soDaChon = dsHang.reduce((s, h) => s + (boChon.has(h.productId) ? 0 : 1), 0);
  const tongLuongChon = dsHang.reduce((s, h) => s + (boChon.has(h.productId) ? 0 : h.soLuong), 0);

  const doiChonHang = (id: string) =>
    setBoChon((cu) => {
      const moi = new Set(cu);
      if (moi.has(id)) moi.delete(id);
      else moi.add(id);
      return moi;
    });

  /** Bấm ô của nhóm: đang chọn đủ thì bỏ hết, chưa đủ thì chọn hết. */
  const doiChonNhom = (ds: HangBaoCao[], dangChonHet: boolean) =>
    setBoChon((cu) => {
      const moi = new Set(cu);
      for (const h of ds) {
        if (dangChonHet) moi.add(h.productId);
        else moi.delete(h.productId);
      }
      return moi;
    });

  /* ------------------------------ Dựng danh sách ------------------------------ */

  const sapXepDung = sapXepHopLe(kieu, sapXep);
  const phat = useMemo(
    () => dungPhat(du, nhomTheoId, boChon, sapXepDung, chieu),
    [du, nhomTheoId, boChon, sapXepDung, chieu],
  );
  const coHang = phat.tong.soNguoi > 0;

  /* ------------------------------ In ấn ------------------------------ */

  const inDanhSach = () => {
    if (!coHang) return;
    document.body.classList.add("in-phat");
    setTimeout(() => {
      window.print();
      document.body.classList.remove("in-phat");
    }, 80);
  };

  const thamSoIn = {
    phat,
    settings,
    tu,
    den,
    tieuDe,
    ghiChu,
    kieu,
    kemTongHop,
  };

  return (
    <div className="flex flex-col gap-3">
      {/* -------------------------- Khoảng thời gian -------------------------- */}
      <The so="01" tieuDe="Khoảng thời gian" phuDe="Chọn kỳ bán để lấy hàng cần phát">
        <div className="flex flex-wrap items-center gap-2 p-4">
          <OChonKhoang
            giaTri={preset}
            onDoi={datNhanh}
            chon={[
              { khoa: "homnay", nhan: "Hôm nay" },
              { khoa: "7ngay", nhan: "7 ngày" },
              { khoa: "thangnay", nhan: "Tháng này" },
              { khoa: "thangtruoc", nhan: "Tháng trước" },
            ]}
          />
          <OKhoangNgay tu={tu} den={den} onTu={setTu} onDen={setDen} nhan="Khoảng phát hàng" />
          <span className="ml-auto font-mono text-[10.5px] tracking-[0.03em] text-muc-mo uppercase">
            {dangTai ? "Đang tổng hợp…" : `${so(du?.tongQuan.soPhieu ?? 0)} phiếu trong kỳ`}
          </span>
        </div>
      </The>

      {/* --------------------------- Chọn mặt hàng --------------------------- */}
      <The
        so="02"
        tieuDe="Loại hàng cần phát"
        phuDe="Tích chọn mặt hàng sẽ có trong danh sách in"
        hanhDong={
          <>
            <span className="font-mono text-[10.5px] tracking-[0.03em] text-muc-nhat">
              {so(soDaChon)}/{so(dsHang.length)} mặt hàng · {so(tongLuongChon)} đơn vị
            </span>
            <Nut co="sm" onClick={() => setBoChon(new Set())} disabled={soDaChon === dsHang.length}>
              Chọn tất cả
            </Nut>
            <Nut
              co="sm"
              onClick={() => setBoChon(new Set(dsHang.map((h) => h.productId)))}
              disabled={soDaChon === 0}
            >
              Bỏ chọn
            </Nut>
          </>
        }
      >
        {dsHang.length === 0 ? (
          <div className="flex items-center gap-2 px-4 py-6 text-[13px] text-muc-nhat">
            <BieuTuong ten="canh" className="h-4 w-4 shrink-0 text-moc" />
            {dangTai ? "Đang tải danh sách mặt hàng…" : "Không có mặt hàng nào được bán trong khoảng này."}
          </div>
        ) : (
          <div className="grid gap-2.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {nhomHop.map((g) => {
              const daChon = g.sanPham.filter((h) => !boChon.has(h.productId)).length;
              const het = daChon === g.sanPham.length;
              const tongNhom = g.sanPham.reduce(
                (s, h) => s + (boChon.has(h.productId) ? 0 : h.soLuong),
                0,
              );
              return (
                <div key={g.nhom} className="overflow-hidden rounded-md border border-ke bg-giay-cao">
                  <label className="flex cursor-pointer items-center gap-2 border-b border-ke/70 bg-giay/60 px-3 py-2">
                    <OTich
                      checked={het}
                      indeterminate={daChon > 0 && !het}
                      onChange={() => doiChonNhom(g.sanPham, het)}
                      ariaLabel={`Chọn cả nhóm ${g.nhom}`}
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muc">
                      {g.nhom}
                    </span>
                    <span className="shrink-0 font-mono text-[9.5px] tracking-[0.03em] text-muc-mo">
                      {so(daChon)}/{so(g.sanPham.length)} · {so(tongNhom)}
                    </span>
                  </label>
                  <div className="flex flex-col py-1">
                    {g.sanPham.map((h) => {
                      const chon = !boChon.has(h.productId);
                      return (
                        <label
                          key={h.productId}
                          className="flex cursor-pointer items-start gap-2 px-3 py-1 transition-colors hover:bg-giay/70"
                        >
                          <OTich
                            checked={chon}
                            onChange={() => doiChonHang(h.productId)}
                            ariaLabel={`Chọn ${h.ten}`}
                            className="mt-0.5"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] text-muc">{h.ten}</span>
                            <span className="block font-mono text-[9.5px] tracking-[0.02em] text-muc-mo">
                              {h.ma} · {h.donViTinh}
                            </span>
                          </span>
                          <span className="so shrink-0 text-[12px] font-semibold text-muc">
                            {so(h.soLuong)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </The>

      {/* --------------------------- Thứ tự và mẫu in --------------------------- */}
      <The so="03" tieuDe="Thứ tự và mẫu in" phuDe="Chọn cách sắp xếp danh sách trước khi in">
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <ONhan>Kiểu danh sách</ONhan>
            <OChon value={kieu} onChange={(e) => setKieu(e.target.value as KieuDanhSachPhat)}>
              {DS_KIEU_PHAT.map((k) => (
                <option key={k.khoa} value={k.khoa}>
                  {k.nhan}
                </option>
              ))}
            </OChon>
            <p className="mt-1 text-[11px] leading-snug text-muc-nhat">
              {DS_KIEU_PHAT.find((k) => k.khoa === kieu)?.moTa}
            </p>
          </div>

          <div>
            <ONhan>Sắp xếp theo</ONhan>
            <OChon value={sapXepDung} onChange={(e) => setSapXep(e.target.value as SapXepPhat)}>
              {DS_SAP_XEP_PHAT.filter((s) => kieu !== "theo_mon" || s.khoa === "matHang" || s.khoa === "soLuong").map(
                (s) => (
                  <option key={s.khoa} value={s.khoa}>
                    {s.nhan}
                  </option>
                ),
              )}
            </OChon>
          </div>

          <div>
            <ONhan>Thứ tự</ONhan>
            <OChon value={String(chieu)} onChange={(e) => setChieu(e.target.value === "-1" ? -1 : 1)}>
              <option value="1">Tăng dần</option>
              <option value="-1">Giảm dần</option>
            </OChon>
          </div>

          <div>
            <ONhan>Tiêu đề trên bản in</ONhan>
            <OText value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} placeholder="Danh sách phát hàng" />
          </div>

          <div className="sm:col-span-2">
            <ONhan>Ghi chú dưới tiêu đề</ONhan>
            <OText
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Ví dụ: Phát tại kho căn tin, buổi sáng"
            />
          </div>

          <div className="flex items-end">
            <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-ke-dam bg-white px-2.5 text-[13px] text-muc-nhat shadow-xs transition hover:border-muc/40 hover:text-muc">
              <input
                type="checkbox"
                className="h-4 w-4 accent-muc"
                checked={kemTongHop}
                onChange={(e) => setKemTongHop(e.target.checked)}
              />
              Kèm bảng tổng hợp mặt hàng
            </label>
          </div>

          <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-1 xl:justify-end">
            <Nut onClick={() => setXemTruoc(true)} disabled={!coHang}>
              Xem trước
            </Nut>
            <Nut kieu="chinh" onClick={inDanhSach} disabled={!coHang}>
              <BieuTuong ten="in" className="h-4 w-4" /> In danh sách
            </Nut>
          </div>
        </div>
      </The>

      {/* ------------------------------ Xem trước ------------------------------ */}
      <The
        so="04"
        tieuDe="Xem trước danh sách"
        phuDe={
          coHang
            ? `${so(phat.tong.soNguoi)} can phạm · ${so(phat.tong.soMatHang)} mặt hàng · ${so(phat.tong.soLuong)} đơn vị`
            : "Chưa có mặt hàng nào được chọn"
        }
      >
        {!du || du.tongQuan.soPhieu === 0 ? (
          <Trong
            tieuDe="Chưa có phiếu bán nào trong khoảng thời gian này"
            moTa="Chọn khoảng ngày khác, hoặc lập phiếu bán ở màn hình Bán hàng."
            icon="phieu"
          />
        ) : !coHang ? (
          <Trong
            tieuDe="Chưa chọn mặt hàng nào"
            moTa="Tích chọn ít nhất một mặt hàng ở thẻ “Loại hàng cần phát” để dựng danh sách."
            icon="kho"
          />
        ) : (
          <BangXemTruoc phat={phat} kieu={kieu} />
        )}
      </The>

      {/* Bản in nằm ngoài khung ứng dụng; CSS chỉ hiện nó khi thân trang mang class "in-phat" */}
      {daMount &&
        createPortal(
          <div id="print-phat">{coHang && <PhieuPhat {...thamSoIn} />}</div>,
          document.body,
        )}

      {/* Hộp xem trước đúng cỡ trước khi in */}
      {xemTruoc && du && coHang && (
        <div className="khong-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-muc/45 p-4 pt-10">
          <div className="hop-noi w-full max-w-4xl rounded-lg border border-ke bg-white shadow-noi">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ke px-4 py-3">
              <div>
                <h3 className="font-serif text-[15px] font-semibold text-muc">Xem trước danh sách phát</h3>
                <p className="font-mono text-[10px] tracking-[0.02em] text-muc-mo">
                  {DS_KIEU_PHAT.find((k) => k.khoa === kieu)?.nhan} · {so(phat.tong.soNguoi)} can phạm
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
                    inDanhSach();
                  }}
                >
                  <BieuTuong ten="in" className="h-4 w-4" /> In
                </Nut>
              </div>
            </header>
            <div className="mem-cuon max-h-[76vh] overflow-auto p-6">
              <PhieuPhat {...thamSoIn} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Ô tích 3 trạng thái ------------------------------ */

/** Ô tích có trạng thái "chọn một phần" — dùng cho ô chọn cả nhóm hàng. */
function OTich({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
  className = "",
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
  className?: string;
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
      className={`h-4 w-4 shrink-0 cursor-pointer accent-muc ${className}`}
    />
  );
}

/* ------------------------------ Bảng xem trước ------------------------------ */

const GIOI_HAN_XEM = 60;

function BangXemTruoc({ phat, kieu }: { phat: DanhSachPhat; kieu: KieuDanhSachPhat }) {
  const lopDau = `${LOP_TIEU_DE_BANG} [&>tr>th]:border-b [&>tr>th]:border-ke [&>tr>th]:px-3 [&>tr>th]:py-2 [&>tr>th]:text-left [&>tr>th]:font-medium`;
  const lopDong = "[&>td]:border-b [&>td]:border-ke/60 [&>td]:px-3 [&>td]:py-1.5";

  if (kieu === "theo_mon") {
    const ds = phat.mon.slice(0, GIOI_HAN_XEM);
    return (
      <>
        <div className="mem-cuon overflow-x-auto">
          <Table className="w-full border-collapse text-[13px] sm:min-w-[640px]">
            <TableHeader className={lopDau}>
              <TableRow>
                <TableHead>Mặt hàng</TableHead>
                <TableHead className="w-16 text-center">ĐVT</TableHead>
                <TableHead>Người nhận</TableHead>
                <TableHead className="w-24 text-right">Số lượng</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ds.map((m) => (
                <TableRow key={m.productId} className={lopDong}>
                  <TableCell>
                    <div className="font-semibold text-muc">{m.ten}</div>
                    <div className="font-mono text-[9.5px] tracking-[0.02em] text-muc-mo">{m.ma}</div>
                  </TableCell>
                  <TableCell className="text-center text-muc-nhat">{m.donViTinh}</TableCell>
                  <TableCell className="text-[12px] text-muc-nhat">
                    {m.nguoi.map((p) => `${p.hoTen} ×${so(p.soLuong)}`).join("; ")}
                  </TableCell>
                  <TableCell className="so text-right font-semibold text-muc">{so(m.soLuong)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <GhiChuRutGon hien={ds.length} tong={phat.mon.length} />
      </>
    );
  }

  if (kieu === "chi_tiet") {
    const ds = phat.dong.slice(0, GIOI_HAN_XEM);
    return (
      <>
        <div className="mem-cuon overflow-x-auto">
          <Table className="w-full border-collapse text-[13px] sm:min-w-[720px]">
            <TableHeader className={lopDau}>
              <TableRow>
                <TableHead className="w-10 text-center">STT</TableHead>
                <TableHead className="w-24">Buồng giam</TableHead>
                <TableHead className="w-52">Họ và tên</TableHead>
                <TableHead>Mặt hàng</TableHead>
                <TableHead className="w-16 text-center">ĐVT</TableHead>
                <TableHead className="w-24 text-right">Số lượng</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ds.map((d, i) => (
                <TableRow key={`${d.khoa}-${d.mon.productId}`} className={lopDong}>
                  <TableCell className="text-center font-mono text-[10.5px] text-muc-mo">{i + 1}</TableCell>
                  <TableCell className="text-muc-nhat">{d.buongGiam || "—"}</TableCell>
                  <TableCell className="font-medium text-muc">{d.hoTen}</TableCell>
                  <TableCell className="text-muc-nhat">{d.mon.ten}</TableCell>
                  <TableCell className="text-center text-muc-nhat">{d.mon.donViTinh}</TableCell>
                  <TableCell className="so text-right font-semibold text-muc">{so(d.mon.soLuong)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <GhiChuRutGon hien={ds.length} tong={phat.dong.length} />
      </>
    );
  }

  const ds = phat.nguoi.slice(0, GIOI_HAN_XEM);
  return (
    <>
      <div className="mem-cuon overflow-x-auto">
        <Table className="w-full border-collapse text-[13px] sm:min-w-[720px]">
          <TableHeader className={lopDau}>
            <TableRow>
              <TableHead className="w-10 text-center">STT</TableHead>
              <TableHead className="w-24">Buồng giam</TableHead>
              <TableHead className="w-52">Họ và tên</TableHead>
              <TableHead>Các mặt hàng</TableHead>
              <TableHead className="w-20 text-right">Tổng SL</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ds.map((n, i) => (
              <TableRow key={n.khoa} className={lopDong}>
                <TableCell className="text-center font-mono text-[10.5px] text-muc-mo">{i + 1}</TableCell>
                <TableCell className="text-muc-nhat">{n.buongGiam || "—"}</TableCell>
                <TableCell className="font-medium text-muc">{n.hoTen}</TableCell>
                <TableCell className="text-[12px] text-muc-nhat">
                  {n.mon.map((m) => `${m.ten} ×${so(m.soLuong)}`).join("; ")}
                </TableCell>
                <TableCell className="so text-right font-semibold text-muc">{so(n.tong)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <GhiChuRutGon hien={ds.length} tong={phat.nguoi.length} />
    </>
  );
}

function GhiChuRutGon({ hien, tong }: { hien: number; tong: number }) {
  if (tong <= hien) {
    return (
      <div className="border-t border-ke bg-giay/60 px-4 py-2 font-mono text-[10px] tracking-[0.03em] text-muc-nhat">
        Xem trước {so(hien)} dòng — bản in có đầy đủ.
      </div>
    );
  }
  return (
    <div className="border-t border-ke bg-giay/60 px-4 py-2 font-mono text-[10px] tracking-[0.03em] text-muc-nhat">
      Xem trước {so(hien)}/{so(tong)} dòng — bản in có đầy đủ {so(tong)} dòng.
    </div>
  );
}
