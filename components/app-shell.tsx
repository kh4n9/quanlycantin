"use client";

import dynamic from "next/dynamic";
import { StoreProvider, useStore } from "@/lib/store";
import { ManDangNhap } from "./man-dang-nhap";
import { Logo } from "./logo";
import { PhieuInProvider } from "./print";
import { HopThongBao } from "./ui-co-ban";

// Toàn bộ khung sau đăng nhập (thanh mục lục, màn hình nghiệp vụ, hộp thoại) được
// tách gói riêng: người chưa đăng nhập chỉ tải màn hình đăng nhập nhẹ.
const KhungChinh = dynamic(() => import("./khung-chinh").then((m) => m.KhungChinh), {
  loading: () => <DangMoSo />,
});

function DangMoSo() {
  return (
    <div className="khong-in flex min-h-screen flex-col items-center justify-center gap-5 bg-muc text-giay/60">
      <Logo className="h-12 w-12 opacity-90" />
      <div className="flex items-center gap-2.5 font-mono text-[10.5px] tracking-[0.16em] uppercase">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-dau" />
        Đang mở sổ dữ liệu…
      </div>
    </div>
  );
}

function Khung() {
  const { nguoiDung, dangKhoiDong, loi } = useStore();

  if (dangKhoiDong) return <DangMoSo />;

  if (loi) {
    return (
      <div className="khong-in flex min-h-screen items-center justify-center bg-giay p-4">
        <div className="hop-noi max-w-md rounded-lg border border-ke bg-giay-cao p-5 text-sm text-muc shadow-noi">
          <div className="nhan-muc text-dau">Không kết nối được máy chủ dữ liệu</div>
          <p className="mt-2 leading-relaxed">{loi}</p>
          <p className="mt-2 text-muc-nhat">
            Kiểm tra lại{" "}
            <code className="rounded-sm border border-ke bg-giay px-1 font-mono text-[12px]">MONGODB_URI</code> trong file{" "}
            <code className="rounded-sm border border-ke bg-giay px-1 font-mono text-[12px]">.env</code> và kết nối mạng.
          </p>
        </div>
      </div>
    );
  }

  if (!nguoiDung) {
    return (
      <>
        <ManDangNhap />
        <HopThongBao />
      </>
    );
  }

  return <KhungChinh nguoiDung={nguoiDung} />;
}

export function AppShell({ coPhien = true }: { coPhien?: boolean }) {
  return (
    <StoreProvider coPhien={coPhien}>
      <PhieuInProvider>
        <Khung />
      </PhieuInProvider>
    </StoreProvider>
  );
}
