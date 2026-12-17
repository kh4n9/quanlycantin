"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiClient, type BaoCao } from "@/lib/client";
import { inBangCheDo } from "@/lib/in-an";
import { useStore } from "@/lib/store";
import { taiExcel, type TrangExcel } from "@/lib/excel";
import { DS_KIEU_IN } from "@/lib/mau-in";
import type { KieuInThieu } from "@/lib/types";
import { useDaMount, useNap } from "@/lib/use-nap";
import { PhieuThieu } from "./in-thieu";
import { dauThang, homNay, luiNgay, ngayVN, so, tien } from "@/lib/format";
import { baoLoi, BieuTuong, Nut, OChonKhoang, OKhoangNgay, Trong } from "./ui";
import { HopChiTietPhieu } from "./hop-chi-tiet-phieu";
import {
  BangXepHang,
  BieuDoTheoNgay,
  ChiSoNhanh,
  HangConThieu,
  HopChiTietCanPham,
  HopChiTietHang,
  HopChiTietNgay,
  Tile,
  type CanPhamBaoCao,
  type HangBaoCao,
  type NgayBaoCao,
} from "./bao-cao-chi-tiet";

export function ManBaoCao() {
  const { settings } = useStore();
  const [tu, setTu] = useState(dauThang());
  const [den, setDen] = useState(homNay());
  const [du, setDu] = useState<BaoCao | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [chiTietHang, setChiTietHang] = useState<HangBaoCao | null>(null);
  const [chiTietCanPham, setChiTietCanPham] = useState<CanPhamBaoCao | null>(null);
  const [chiTietNgay, setChiTietNgay] = useState<NgayBaoCao | null>(null);
  // Mã phiếu đang mở trong hộp chi tiết dùng chung (có bù hàng / sửa phiếu).
  const [phieuDangXem, setPhieuDangXem] = useState<string | null>(null);
  // Chỉ phản hồi của lần tải mới nhất được phép cập nhật màn hình.
  const lanNap = useRef(0);
  // Portal cần document nên chỉ dựng sau khi đã sang phía trình duyệt
  const daMount = useDaMount();

  // Kiểu sắp danh sách khi in, lấy mặc định từ mẫu đã lưu trong Cài đặt
  const [kieuIn, setKieuIn] = useState<KieuInThieu>(settings.mauInThieu.kieuIn);
  const [xemTruocThieu, setXemTruocThieu] = useState(false);

  /**
   * In danh sách hàng còn thiếu để đi phát.
   *
   * Nội dung in nằm ở #print-thieu bên ngoài khung ứng dụng; thân trang mang
   * class "in-thieu" để CSS chọn in phần này thay vì in phiếu bán.
   */
  const inDanhSachThieu = () => {
    inBangCheDo("in-thieu");
  };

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

  /** Các chỉ số dẫn xuất, chỉ tính lại khi dữ liệu báo cáo đổi. */
  const nhanh = useMemo(() => {
    if (!du || du.tongQuan.soPhieu === 0) return null;
    const tq = du.tongQuan;
    const soNgayCoBan = du.theoNgay.filter((n) => n.soPhieu > 0).length;
    const ngayCao = [...du.theoNgay].sort((a, b) =>
      tq.coDungTien ? b.doanhThu - a.doanhThu : b.soPhieu - a.soPhieu,
    )[0];
    return {
      soNgayCoBan,
      tbPhieuNgay: soNgayCoBan ? tq.soPhieu / soNgayCoBan : 0,
      tbGiaTri: tq.soPhieu ? tq.doanhThu / tq.soPhieu : 0,
      tbHang: tq.soPhieu ? tq.soLuongHang / tq.soPhieu : 0,
      ngayCao,
      topHang: du.theoHang[0] ?? null,
      topNguoi: du.theoCanPham[0] ?? null,
    };
  }, [du]);

  const datNhanh = (kieu: "homnay" | "7ngay" | "thangnay" | "thangtruoc") => {
    const d = new Date();
    if (kieu === "homnay") {
      setTu(homNay());
      setDen(homNay());
    } else if (kieu === "7ngay") {
      setTu(luiNgay(6));
      setDen(homNay());
    } else if (kieu === "thangnay") {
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

  // Phím gạt khoảng ngày sáng đúng ô đang áp dụng; chọn tay thì không ô nào sáng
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

  const xuatExcel = () => {
    if (!du) return;
    const khoang = `${ngayVN(tu)} – ${ngayVN(den)}`;
    const tq = du.tongQuan;

    const tongQuan: (string | number | null)[][] = [
      ["Số phiếu bán", tq.soPhieu],
      ["Số lượng hàng đã bán", tq.soLuongHang],
      ["Số mặt hàng khác nhau", tq.soMatHang],
      ["Số can phạm đã mua", tq.soCanPham],
    ];
    if (tq.coDungTien) tongQuan.push(["Doanh thu", tq.doanhThu]);

    // Trang hàng thiếu chỉ thêm khi thật sự có, tránh xuất ra bảng trống
    const trangThieu: TrangExcel[] =
      du.hangThieu.length > 0
        ? [
            {
              ten: "Tổng hợp hàng thiếu",
              // Số phiếu ở đây là số phiếu riêng biệt nên không cộng dồn theo cột,
              // vì một phiếu có thể thiếu nhiều mặt hàng. Ghi rõ ở dòng tiêu đề.
              tieuDe: `Hàng còn thiếu cần bù — ${du.hangThieu.length} mặt hàng, ${du.tongQuan.soPhieuThieu} phiếu, ${du.tongQuan.tongLuongThieu} đơn vị`,
              tieuDeCot: ["Mã hàng", "Tên mặt hàng", "ĐVT", "Số phiếu", "Tổng còn thiếu"],
              dong: [
                ...du.hangThieu.map((h) => [h.ma, h.ten, h.donViTinh, h.phieu.length, h.conThieu]),
                // Dòng tổng chỉ cộng cột số lượng; cột số phiếu để trống cho khỏi
                // thành con số sai (cộng theo cột sẽ đếm trùng phiếu thiếu nhiều món)
                ["", "TỔNG CỘNG", "", null, du.tongQuan.tongLuongThieu],
              ],
              cotTien: [],
              doRong: [14, 32, 10, 12, 18],
            },
            {
              ten: "Chi tiết theo buồng",
              tieuDe: `Danh sách phát hàng còn thiếu — ${du.tongQuan.soPhieuThieu} phiếu, ${du.tongQuan.tongLuongThieu} đơn vị`,
              // Sắp theo buồng rồi tới phiếu để đi phát lần lượt từng buồng
              tieuDeCot: [
                "Buồng giam",
                "Số phiếu",
                "Ngày bán",
                "Họ tên",
                "Mã hàng",
                "Tên mặt hàng",
                "ĐVT",
                "Còn thiếu",
                "Ghi chú",
              ],
              dong: [
                ...du.thieuTheoPhieu.map((r) => [
                  r.buongGiam || "—",
                  r.soPhieu,
                  ngayVN(r.ngay),
                  r.hoTen,
                  r.ma,
                  r.ten,
                  r.donViTinh,
                  r.conThieu,
                  r.ghiChu,
                ]),
                // Cột ghi chú để trống ở dòng tổng vì cộng chữ lại không có nghĩa
                ["", "TỔNG CỘNG", "", "", "", "", "", du.tongQuan.tongLuongThieu, ""],
              ],
              doRong: [12, 16, 12, 26, 14, 26, 9, 11, 30],
            },
          ]
        : [];

    void taiExcel(`bao-cao_${tu}_${den}`, [
      {
        ten: "Tổng quan",
        tieuDe: `Báo cáo bán hàng căn tin — ${khoang}`,
        tieuDeCot: ["Chỉ tiêu", "Giá trị"],
        dong: tongQuan,
        cotTien: [1],
        doRong: [28, 18],
      },
      {
        ten: "Theo ngày",
        tieuDeCot: ["Ngày", "Số phiếu", "Doanh thu"],
        dong: du.theoNgay.map((n) => [ngayVN(n.ngay), n.soPhieu, n.doanhThu]),
        cotTien: [2],
        doRong: [14, 12, 18],
      },
      {
        ten: "Mặt hàng",
        tieuDeCot: ["Mã", "Tên mặt hàng", "ĐVT", "Số phiếu", "Số can phạm", "Số lượng đã bán", "Doanh thu"],
        dong: [
          ...du.theoHang.map((h) => [
            h.ma,
            h.ten,
            h.donViTinh,
            h.soPhieu,
            h.soCanPham,
            h.soLuong,
            h.doanhThu,
          ]),
          // Dòng tổng chỉ cộng số lượng và doanh thu. Số phiếu và số can phạm
          // không cộng theo cột được (một phiếu mua nhiều món sẽ bị đếm trùng),
          // nên để trống — hai con số tổng quát nằm ở trang "Tổng quan".
          ["", "TỔNG CỘNG", "", null, null, du.tongQuan.soLuongHang, du.tongQuan.doanhThu],
        ],
        cotTien: [6],
        doRong: [14, 32, 10, 10, 13, 18, 18],
      },
      ...trangThieu,
      {
        ten: "Can phạm",
        tieuDeCot: ["Họ tên", "Năm sinh", "Buồng giam", "Số phiếu", "Số lượng hàng", "Doanh thu"],
        dong: du.theoCanPham.map((p) => [
          p.hoTen,
          p.namSinh || null,
          p.buongGiam,
          p.soPhieu,
          p.soLuongHang,
          p.doanhThu,
        ]),
        cotTien: [5],
        doRong: [26, 10, 12, 10, 16, 18],
      },
    ]).catch((e) => baoLoi((e as Error).message));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Bộ lọc — một hàng phía trên các biểu đồ */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ke bg-giay-cao px-3.5 py-3 shadow-the">
        <span className="mr-1 font-serif text-[14px] font-semibold text-muc">Khoảng thời gian</span>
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
        <OKhoangNgay tu={tu} den={den} onTu={setTu} onDen={setDen} nhan="Khoảng báo cáo" />
        <Nut onClick={xuatExcel} disabled={!du} className="ml-auto">
          <BieuTuong ten="tai" /> Xuất Excel
        </Nut>
      </div>

      {dangTai && !du ? (
        <div className="rounded-lg border border-ke bg-giay-cao py-16 text-center font-mono text-[11px] tracking-[0.06em] text-muc-mo uppercase shadow-the">
          Đang tổng hợp số liệu…
        </div>
      ) : !du || du.tongQuan.soPhieu === 0 ? (
        <div className="rounded-lg border border-ke bg-giay-cao shadow-the">
          <Trong
            tieuDe="Chưa có phiếu bán nào trong khoảng thời gian này"
            moTa="Chọn khoảng ngày khác, hoặc lập phiếu bán ở màn hình Bán hàng."
          />
        </div>
      ) : (
        <>
          {du.tongQuan.soPhieuThieu > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-moc/30 border-l-[3px] border-l-moc bg-moc-nhat px-3.5 py-2.5 text-[13px] text-muc shadow-xs">
              <BieuTuong ten="canh" className="h-4 w-4 shrink-0 text-moc" />
              <span>
                Đang có <b className="font-semibold">{so(du.tongQuan.soPhieuThieu)}</b> phiếu còn nợ hàng can phạm, tổng
                cộng <b className="font-semibold">{so(du.tongQuan.tongLuongThieu)}</b> đơn vị chưa giao. Chi tiết ở mục
                “Hàng còn thiếu” bên dưới.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Tile
              nhan="Số phiếu bán"
              giaTri={so(du.tongQuan.soPhieu)}
              chinh
              icon="phieu"
              soSanh={du.soSanh ? { hienTai: du.tongQuan.soPhieu, truoc: du.soSanh.soPhieu } : undefined}
            />
            {du.tongQuan.coDungTien ? (
              <Tile
                nhan="Doanh thu"
                giaTri={tien(du.tongQuan.doanhThu)}
                icon="bieu"
                soSanh={du.soSanh ? { hienTai: du.tongQuan.doanhThu, truoc: du.soSanh.doanhThu } : undefined}
              />
            ) : (
              <Tile
                nhan="Số can phạm đã mua"
                giaTri={so(du.tongQuan.soCanPham)}
                icon="nguoi"
                soSanh={du.soSanh ? { hienTai: du.tongQuan.soCanPham, truoc: du.soSanh.soCanPham } : undefined}
              />
            )}
            <Tile
              nhan="Số lượng hàng đã bán"
              giaTri={so(du.tongQuan.soLuongHang)}
              phu={`TB ${so(du.tongQuan.soPhieu ? du.tongQuan.soLuongHang / du.tongQuan.soPhieu : 0)} đơn vị/phiếu`}
              icon="kho"
              soSanh={du.soSanh ? { hienTai: du.tongQuan.soLuongHang, truoc: du.soSanh.soLuongHang } : undefined}
            />
            {du.tongQuan.coDungTien ? (
              <Tile
                nhan="Can phạm đã mua"
                giaTri={so(du.tongQuan.soCanPham)}
                phu={`${so(du.tongQuan.soMatHang)} mặt hàng khác nhau`}
                icon="nguoi"
                soSanh={du.soSanh ? { hienTai: du.tongQuan.soCanPham, truoc: du.soSanh.soCanPham } : undefined}
              />
            ) : (
              <Tile
                nhan="Số mặt hàng khác nhau"
                giaTri={so(du.tongQuan.soMatHang)}
                icon="kho"
                soSanh={du.soSanh ? { hienTai: du.tongQuan.soMatHang, truoc: du.soSanh.soMatHang } : undefined}
              />
            )}
          </div>

          {nhanh && (
            <ChiSoNhanh
              coDungTien={du.tongQuan.coDungTien}
              tbPhieuNgay={nhanh.tbPhieuNgay}
              soNgayCoBan={nhanh.soNgayCoBan}
              tbGiaTri={nhanh.tbGiaTri}
              tbHang={nhanh.tbHang}
              ngayCao={nhanh.ngayCao}
              topHang={nhanh.topHang}
              topNguoi={nhanh.topNguoi}
              onChonHang={setChiTietHang}
              onChonNguoi={setChiTietCanPham}
              onChonNgay={setChiTietNgay}
            />
          )}

          <BieuDoTheoNgay data={du.theoNgay} dungTien={du.tongQuan.coDungTien} onChonNgay={setChiTietNgay} />

          <HangConThieu
            hang={du.hangThieu}
            tu={tu}
            den={den}
            kieuIn={kieuIn}
            setKieuIn={setKieuIn}
            onIn={du.thieuTheoPhieu.length > 0 ? inDanhSachThieu : undefined}
            onXemTruoc={du.thieuTheoPhieu.length > 0 ? () => setXemTruocThieu(true) : undefined}
            onChonHang={(productId) => {
              const h = du.theoHang.find((x) => x.productId === productId);
              if (h) setChiTietHang(h);
            }}
            onChonPhieu={setPhieuDangXem}
          />

          <BangXepHang
            tieuDe="Mặt hàng đã bán"
            phuDe={du.tongQuan.coDungTien ? "Xếp theo doanh thu · bấm để xem chi tiết" : "Xếp theo số lượng đã bán · bấm để xem chi tiết"}
            cot="Số lượng"
            hang={du.theoHang.map((h) => ({
              id: h.productId,
              ma: h.ma,
              ten: h.ten,
              soLuong: h.soLuong,
              donVi: h.donViTinh,
              giaTri: du.tongQuan.coDungTien ? h.doanhThu : h.soLuong,
              hienThi: du.tongQuan.coDungTien ? so(h.doanhThu) : so(h.soLuong),
            }))}
            nhanGiaTri="Doanh thu"
            onChon={(id) => {
              const h = du.theoHang.find((x) => x.productId === id);
              if (h) setChiTietHang(h);
            }}
          />

          <BangXepHang
            tieuDe="Can phạm mua hàng"
            phuDe={
              du.tongQuan.coDungTien
                ? "Xếp theo tổng tiền mua · bấm để xem lịch sử"
                : "Xếp theo số lượng hàng đã mua · bấm để xem lịch sử"
            }
            cot="Số phiếu"
            hang={du.theoCanPham.map((p) => ({
              id: p.id,
              ma: p.namSinh ? `SN ${p.namSinh}` : "",
              ten: p.hoTen,
              phu: p.buongGiam,
              soLuong: p.soPhieu,
              donVi: "phiếu",
              giaTri: du.tongQuan.coDungTien ? p.doanhThu : p.soLuongHang,
              hienThi: du.tongQuan.coDungTien ? so(p.doanhThu) : so(p.soLuongHang),
            }))}
            nhanGiaTri="Tổng tiền"
            onChon={(id) => {
              const p = du.theoCanPham.find((x) => x.id === id);
              if (p) setChiTietCanPham(p);
            }}
          />
        </>
      )}

      {chiTietHang && (
        <HopChiTietHang
          hang={chiTietHang}
          dungTien={du?.tongQuan.coDungTien ?? false}
          dong={() => setChiTietHang(null)}
          onChonPhieu={setPhieuDangXem}
          khoaEsc={phieuDangXem !== null}
        />
      )}
      {chiTietCanPham && (
        <HopChiTietCanPham
          canPham={chiTietCanPham}
          dungTien={du?.tongQuan.coDungTien ?? false}
          dong={() => setChiTietCanPham(null)}
          onChonPhieu={setPhieuDangXem}
          khoaEsc={phieuDangXem !== null}
        />
      )}
      {chiTietNgay && (
        <HopChiTietNgay
          ngay={chiTietNgay}
          dungTien={du?.tongQuan.coDungTien ?? false}
          dong={() => setChiTietNgay(null)}
          onChonPhieu={setPhieuDangXem}
          khoaEsc={phieuDangXem !== null}
        />
      )}

      <HopChiTietPhieu
        key={phieuDangXem ?? "dong"}
        orderId={phieuDangXem}
        onDong={() => setPhieuDangXem(null)}
        onThayDoi={() => void nap()}
      />

      {daMount &&
        createPortal(
          <div id="print-thieu">
            {du && du.thieuTheoPhieu.length > 0 && (
              <PhieuThieu
                du={du}
                settings={settings}
                tu={tu}
                den={den}
                kieuIn={kieuIn}
                mau={settings.mauInThieu}
              />
            )}
          </div>,
          document.body,
        )}

      {/* Xem trước danh sách phát trước khi in */}
      {xemTruocThieu && du && (
        <div className="khong-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-muc/45 p-4 pt-10">
          <div className="hop-noi w-full max-w-4xl rounded-lg border border-ke bg-white shadow-noi">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ke px-4 py-3">
              <div>
                <h3 className="font-serif text-[15px] font-semibold text-muc">Xem trước danh sách phát</h3>
                <p className="font-mono text-[10px] tracking-[0.02em] text-muc-mo">
                  {DS_KIEU_IN.find((k) => k.khoa === kieuIn)?.nhan} — mẫu in sửa trong Cài đặt
                </p>
              </div>
              <div className="flex gap-2">
                <Nut co="sm" onClick={() => setXemTruocThieu(false)}>
                  Đóng
                </Nut>
                <Nut
                  co="sm"
                  kieu="chinh"
                  onClick={() => {
                    setXemTruocThieu(false);
                    inDanhSachThieu();
                  }}
                >
                  <BieuTuong ten="in" className="h-4 w-4" /> In
                </Nut>
              </div>
            </header>
            <div className="mem-cuon max-h-[76vh] overflow-auto p-6">
              <PhieuThieu
                du={du}
                settings={settings}
                tu={tu}
                den={den}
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
