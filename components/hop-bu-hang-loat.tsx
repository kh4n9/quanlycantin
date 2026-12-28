"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/client";
import { homNay, ngayVN, so, tenPhieu } from "@/lib/format";
import type { LineItem, Order } from "@/lib/types";
import { bao, baoLoi, BieuTuong, HopThoai, Nhan, Nut, ONhan, OText } from "./ui";

export type DongBuLoat = {
  item: LineItem;
  con: number;
};

export type PhieuBuLoat = {
  order: Order;
  dong: DongBuLoat[];
};

/**
 * Hộp bù hàng cho nhiều phiếu cùng lúc.
 *
 * Mỗi phiếu đã chọn hiện đủ các món còn thiếu, mặc định điền sẵn số còn thiếu.
 * Người dùng có thể sửa từng món (hoặc để 0 để bỏ qua) rồi lưu một lần với cùng
 * ngày bù và ghi chú. Mỗi phiếu vẫn được gọi API riêng nên lỗi của phiếu này
 * không làm mất kết quả của các phiếu đã lưu trước đó.
 */
export function HopBuHangLoat({
  ds,
  dong,
  onLuu,
  onXong,
}: {
  ds: PhieuBuLoat[];
  dong: () => void;
  onLuu: (o: Order) => void;
  /** Gọi khi tất cả phiếu đã bù xong, để nơi gọi xoá lựa chọn. */
  onXong?: () => void;
}) {
  const [dsChon, setDsChon] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(
      ds.map((p) => [
        p.order.id,
        Object.fromEntries(p.dong.map((d) => [d.item.productId, String(d.con)])),
      ]),
    ),
  );
  const [ngayBu, setNgayBu] = useState(homNay());
  const [ghiChu, setGhiChu] = useState("");
  const [dangLuu, setDangLuu] = useState(false);
  const [tienDo, setTienDo] = useState({ daXong: 0, tong: 0 });
  const [daXongIds, setDaXongIds] = useState<Set<string>>(() => new Set());
  const [loi, setLoi] = useState<string[]>([]);

  const dsConLai = ds.filter((p) => !daXongIds.has(p.order.id));

  let tongConLai = 0;
  let tongLanNay = 0;
  let soPhieuCoBu = 0;
  for (const p of dsConLai) {
    let coBu = false;
    for (const d of p.dong) {
      tongConLai += d.con;
      const n = Number(dsChon[p.order.id]?.[d.item.productId]);
      if (Number.isFinite(n) && n > 0) {
        tongLanNay += Math.min(n, d.con);
        coBu = true;
      }
    }
    if (coBu) soPhieuCoBu += 1;
  }

  const suaSoLuong = (orderId: string, productId: string, value: string) => {
    setDsChon((cu) => ({
      ...cu,
      [orderId]: { ...(cu[orderId] ?? {}), [productId]: value },
    }));
  };

  const dienToiDa = () => {
    setDsChon((cu) => {
      const moi = { ...cu };
      for (const p of dsConLai) {
        moi[p.order.id] = Object.fromEntries(p.dong.map((d) => [d.item.productId, String(d.con)]));
      }
      return moi;
    });
    setLoi([]);
  };

  const luuTatCa = async () => {
    if (dangLuu || dsConLai.length === 0) return;

    const dsGui: { phieu: PhieuBuLoat; bu: Record<string, number> }[] = [];
    const loiKiemTra: string[] = [];

    for (const p of dsConLai) {
      const bu: Record<string, number> = {};
      for (const d of p.dong) {
        const raw = (dsChon[p.order.id]?.[d.item.productId] ?? "").trim();
        if (!raw) continue;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 0) {
          loiKiemTra.push(`${tenPhieu(p.order)} — ${d.item.ten}: số lượng phải là số nguyên từ 0 trở lên`);
          continue;
        }
        if (n > d.con) {
          loiKiemTra.push(
            `${tenPhieu(p.order)} — ${d.item.ten}: chỉ còn thiếu ${so(d.con)} ${d.item.donViTinh}`,
          );
          continue;
        }
        if (n > 0) bu[d.item.productId] = n;
      }
      if (Object.keys(bu).length > 0) dsGui.push({ phieu: p, bu });
    }

    if (loiKiemTra.length > 0) {
      setLoi(loiKiemTra);
      baoLoi("Số lượng bù chưa hợp lệ, xem chi tiết bên dưới");
      return;
    }
    if (dsGui.length === 0) {
      baoLoi("Chưa nhập số lượng bù cho phiếu nào");
      return;
    }

    setLoi([]);
    setDangLuu(true);
    setTienDo({ daXong: 0, tong: dsGui.length });

    const daXongMoi = new Set(daXongIds);
    const loiGui: string[] = [];
    let thanhCong = 0;
    let tongDaBu = 0;

    for (let i = 0; i < dsGui.length; i += 1) {
      const { phieu, bu } = dsGui[i];
      try {
        const kq = await apiClient.ghiBuHang(
          phieu.order.id,
          bu,
          ngayBu || homNay(),
          ghiChu.trim(),
        );
        onLuu(kq.order);
        daXongMoi.add(phieu.order.id);
        setDaXongIds(new Set(daXongMoi));
        thanhCong += 1;
        tongDaBu += Object.values(bu).reduce((s, n) => s + n, 0);
      } catch (e) {
        loiGui.push(`${tenPhieu(phieu.order)}: ${(e as Error).message}`);
      }
      setTienDo({ daXong: i + 1, tong: dsGui.length });
    }

    setDangLuu(false);

    if (loiGui.length === 0) {
      bao(`Đã bù hàng cho ${so(thanhCong)} phiếu, tổng ${so(tongDaBu)} đơn vị`);
      onXong?.();
      dong();
      return;
    }

    setLoi(loiGui);
    if (thanhCong > 0) bao(`Đã bù hàng cho ${so(thanhCong)}/${so(dsGui.length)} phiếu`);
    baoLoi(`${so(loiGui.length)} phiếu chưa lưu được — xem chi tiết bên dưới`);
  };

  // Ctrl+Enter lưu cùng thao tác với nút xác nhận
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!dangLuu) void luuTatCa();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <HopThoai
      mo
      dong={() => {
        if (!dangLuu) dong();
      }}
      tieuDe={`Bù hàng hàng loạt — ${so(dsConLai.length)} phiếu`}
      rong="max-w-4xl"
      chanTrang={
        <>
          <Nut onClick={() => { if (!dangLuu) dong(); }} disabled={dangLuu}>
            Đóng
          </Nut>
          <Nut
            kieu="chinh"
            onClick={() => void luuTatCa()}
            disabled={dangLuu || dsConLai.length === 0}
          >
            <BieuTuong ten="check" className="h-4 w-4" />
            {dangLuu
              ? tienDo.tong > 0
                ? `Đang lưu ${so(tienDo.daXong)}/${so(tienDo.tong)}…`
                : "Đang lưu…"
              : `Xác nhận bù ${so(soPhieuCoBu)} phiếu`}
            <span className="ml-1 rounded-sm border border-giay-cao/25 px-1.5 py-0.5 font-mono text-[9.5px] font-normal tracking-[0.02em]">
              Ctrl+↵
            </span>
          </Nut>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-sm border border-ke bg-giay px-3 py-2 text-[12.5px]">
          <span className="font-semibold text-muc">{so(dsConLai.length)} phiếu đã chọn</span>
          <span className="font-mono text-[10.5px] tracking-[0.01em] text-muc-nhat">
            Còn thiếu {so(tongConLai)} đơn vị
          </span>
          <span className="ml-auto">
            <Nhan sac="vang">Lần này bù {so(tongLanNay)} đơn vị</Nhan>
          </span>
        </div>

        <p className="text-[12px] text-muc-nhat">
          Mỗi phiếu hiện các món còn thiếu, mặc định điền sẵn phần còn thiếu. Sửa số lượng nếu chỉ bù một
          phần; để 0 hoặc trống để bỏ qua món đó. Tất cả phiếu dùng chung ngày bù và ghi chú bên dưới.
        </p>

        {loi.length > 0 && (
          <div className="rounded-md border border-dau/30 border-l-[3px] border-l-dau bg-dau-nhat px-3 py-2 text-[12px] text-dau">
            <div className="font-semibold">Chưa lưu được — kiểm tra lại:</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {loi.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <div>
            <ONhan>Ngày bù</ONhan>
            <OText type="date" value={ngayBu} onChange={(e) => setNgayBu(e.target.value)} disabled={dangLuu} />
          </div>
          <div>
            <ONhan>Ghi chú chung</ONhan>
            <OText
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Ví dụ: hàng về đợt 2"
              disabled={dangLuu}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.03em] text-muc-mo uppercase">
            Sẽ ghi bù {so(soPhieuCoBu)} phiếu · {so(tongLanNay)} đơn vị
          </span>
          <Nut co="sm" onClick={dienToiDa} disabled={dangLuu || dsConLai.length === 0}>
            Điền bù hết phần còn thiếu
          </Nut>
        </div>

        <div className="mem-cuon max-h-[46vh] overflow-auto rounded-sm border border-ke">
          {dsConLai.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-muc-nhat">Đã xử lý xong các phiếu đã chọn.</p>
          ) : (
            <div className="divide-y divide-ke/60">
              {dsConLai.map((p) => (
                <div key={p.order.id} className="p-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="so text-[11.5px] font-semibold text-muc">{tenPhieu(p.order)}</span>
                    <span className="font-semibold text-muc">{p.order.hoTen}</span>
                    <span className="font-mono text-[10.5px] tracking-[0.01em] text-muc-nhat">
                      {p.order.buongGiam || "—"} · Ngày bán {ngayVN(p.order.ngay)}
                    </span>
                    <span className="ml-auto">
                      <Nhan sac="vang">
                        Còn thiếu {so(p.dong.reduce((s, d) => s + d.con, 0))} đơn vị
                      </Nhan>
                    </span>
                  </div>
                  <div className="mt-2 divide-y divide-ke/50 rounded-sm border border-ke bg-giay/40">
                    {p.dong.map((d) => (
                      <div
                        key={d.item.productId}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5"
                      >
                        <span className="min-w-0 flex-1 text-[12.5px] text-muc">
                          <span className="font-medium">{d.item.ten}</span>
                          {d.item.ma && (
                            <span className="ml-1.5 font-mono text-[10px] text-muc-mo">{d.item.ma}</span>
                          )}
                        </span>
                        <span className="font-mono text-[10.5px] whitespace-nowrap text-muc-nhat">
                          còn thiếu <b className="so text-moc">{so(d.con)}</b> {d.item.donViTinh}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="font-mono text-[9.5px] tracking-[0.04em] text-muc-mo uppercase">
                            Bù
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={d.con}
                            value={dsChon[p.order.id]?.[d.item.productId] ?? ""}
                            onChange={(e) => suaSoLuong(p.order.id, d.item.productId, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            disabled={dangLuu}
                            aria-label={`Số lượng bù ${d.item.ten} cho phiếu ${p.order.soPhieu}`}
                            className="h-8 w-20 rounded-sm border border-ke-dam bg-white px-2 text-center font-mono text-[12.5px] text-muc outline-none focus:border-muc disabled:bg-giay disabled:text-muc-mo"
                          />
                          <span className="w-12 text-[11px] text-muc-mo">{d.item.donViTinh}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </HopThoai>
  );
}
