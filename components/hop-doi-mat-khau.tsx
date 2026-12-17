"use client";

import { useState } from "react";
import { apiClient } from "@/lib/client";
import { useStore } from "@/lib/store";
import { bao, HopThoai, Nut, ONhan, OText } from "./ui";

/**
 * Hộp thoại đổi mật khẩu của chính người đang đăng nhập.
 *
 * Khung ứng dụng chỉ dựng hộp thoại khi mở (xem app-shell) nên mỗi lần mở là một
 * lần mount mới, state tự trắng. Nếu giữ hộp thoại thường trực, ô "mật khẩu hiện
 * tại" sẽ còn chữ gõ dở từ lần trước — mà ô mật khẩu hiện dấu chấm nên người dùng
 * không nhìn ra, dẫn tới báo sai mật khẩu một cách vô cớ.
 */
export function HopDoiMatKhau({ mo, dong }: { mo: boolean; dong: () => void }) {
  const { napLai, nguoiDung } = useStore();
  const [matKhauCu, setMatKhauCu] = useState("");
  const [matKhauMoi, setMatKhauMoi] = useState("");
  const [nhapLai, setNhapLai] = useState("");
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState("");

  const doi = async () => {
    setLoi("");
    if (matKhauMoi.length < 6) {
      setLoi("Mật khẩu mới phải có ít nhất 6 ký tự");
      return;
    }
    if (matKhauMoi !== nhapLai) {
      setLoi("Nhập lại mật khẩu mới không khớp");
      return;
    }
    setDangLuu(true);
    try {
      await apiClient.doiMatKhau(matKhauCu, matKhauMoi);
      bao("Đã đổi mật khẩu");
      setMatKhauCu("");
      setMatKhauMoi("");
      setNhapLai("");
      await napLai();
      dong();
    } catch (e) {
      const msg = (e as Error).message;
      setLoi(msg);
      // Sai mật khẩu hiện tại thì xoá ô đó, buộc gõ lại từ đầu cho chắc
      if (msg.includes("hiện tại")) setMatKhauCu("");
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <HopThoai
      mo={mo}
      dong={dong}
      tieuDe="Đổi mật khẩu"
      chanTrang={
        <>
          <Nut onClick={dong} disabled={dangLuu}>
            Huỷ
          </Nut>
          <Nut kieu="chinh" onClick={() => void doi()} disabled={dangLuu}>
            {dangLuu ? "Đang lưu…" : "Đổi mật khẩu"}
          </Nut>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {nguoiDung && (
          <div className="rounded-sm border border-ke bg-giay px-3 py-2 text-[12.5px] text-muc-nhat">
            Đang đổi mật khẩu cho tài khoản{" "}
            <b className="so font-semibold text-muc">{nguoiDung.tenDangNhap}</b>
            {nguoiDung.hoTen ? ` — ${nguoiDung.hoTen}` : ""}
          </div>
        )}

        <div>
          <ONhan>Mật khẩu hiện tại</ONhan>
          <OText
            autoFocus
            type="password"
            value={matKhauCu}
            onChange={(e) => setMatKhauCu(e.target.value)}
            // Đây là ô đổi mật khẩu, không phải ô đăng nhập: tắt tự động điền để
            // trình duyệt không chèn mật khẩu cũ đã lưu vào.
            autoComplete="off"
          />
        </div>
        <div>
          <ONhan>Mật khẩu mới (ít nhất 6 ký tự)</ONhan>
          <OText
            type="password"
            value={matKhauMoi}
            onChange={(e) => setMatKhauMoi(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div>
          <ONhan>Nhập lại mật khẩu mới</ONhan>
          <OText
            type="password"
            value={nhapLai}
            onChange={(e) => setNhapLai(e.target.value)}
            autoComplete="new-password"
          />
        </div>

        {loi && (
          <div className="rounded-sm border border-dau/25 border-l-[3px] border-l-dau bg-dau-nhat px-3 py-2 text-[12.5px] text-dau">
            {loi}
            {loi.includes("hiện tại") && (
              <span className="mt-1 block text-dau/85">
                Ô mật khẩu hiện tại đã được xoá. Gõ lại thật chậm, chú ý không để dấu cách ở đầu
                hoặc cuối.
              </span>
            )}
          </div>
        )}
      </div>
    </HopThoai>
  );
}

