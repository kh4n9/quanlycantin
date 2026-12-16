import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { congKhai, nguoiDungHienTai } from "@/lib/auth";
import { khoiTao, layCaiDat } from "@/lib/db";
import { COOKIE_PHIEN } from "@/lib/phien";

export const dynamic = "force-dynamic";

/** Người dùng của phiên hiện tại. 401 nếu chưa đăng nhập. */
export async function GET() {
  // Không có cookie phiên thì chắc chắn chưa đăng nhập: trả lời ngay, không
  // đụng tới cơ sở dữ liệu (khởi động Mongo lần đầu có thể mất vài giây).
  if (!(await cookies()).has(COOKIE_PHIEN)) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }
  try {
    await khoiTao();
    const nd = await nguoiDungHienTai();
    if (!nd) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    return NextResponse.json({ nguoiDung: congKhai(nd), caiDat: await layCaiDat() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
