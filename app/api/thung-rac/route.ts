import { NextResponse } from "next/server";
import { yeuCau } from "@/lib/auth";
import { demThungRac, donThungRacQuaHan, khoiTao, layCaiDat, layThungRac } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Danh sách phiếu bán đang nằm trong thùng rác. `?dem=1` chỉ trả về số lượng. */
export async function GET(req: Request) {
  try {
    await khoiTao();
    const kq = await yeuCau("xoa_phieu");
    if ("res" in kq) return kq.res;

    // Chỉ cần con số hiển thị trên nút thì đếm thẳng, khỏi tải toàn bộ phiếu.
    if (new URL(req.url).searchParams.get("dem")) {
      return NextResponse.json({ soLuong: await demThungRac() });
    }

    // Mở thùng rác là dịp dọn luôn những phiếu đã quá hạn lưu
    const daXoaTuDong = await donThungRacQuaHan();
    const [orders, caiDat] = await Promise.all([layThungRac(), layCaiDat()]);

    return NextResponse.json({ orders, soNgayGiuThungRac: caiDat.soNgayGiuThungRac, daXoaTuDong });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
