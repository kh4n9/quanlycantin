"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiClient, LoiApi } from "./client";
import { MAU_IN_MAC_DINH, MAU_IN_THIEU_MAC_DINH } from "./mau-in";
import type { Quyen } from "./quyen";
import type { NguoiDungCongKhai, Settings } from "./types";
import { useNap } from "./use-nap";

type StoreValue = {
  nguoiDung: NguoiDungCongKhai | null;
  settings: Settings;
  /** true khi đang kiểm tra phiên đăng nhập lần đầu */
  dangKhoiDong: boolean;
  loi: string;
  napLai: () => Promise<void>;
  capNhatSettings: (s: Partial<Settings>) => Promise<void>;
  /** Người dùng hiện tại có quyền này không */
  coQuyen: (q: Quyen) => boolean;
  /** Ghi đè người dùng sau khi tự đổi hồ sơ (ví dụ đổi mật khẩu xong) */
  datNguoiDung: (nd: NguoiDungCongKhai | null) => void;
  /** Trạng thái có dữ liệu form đang nhập dở chưa lưu */
  coDuLieuChuaLuu: boolean;
  datCoDuLieuChuaLuu: (dirty: boolean) => void;
};

const StoreContext = createContext<StoreValue | null>(null);

const khongNap = async () => {};

export function StoreProvider({
  children,
  coPhien = true,
}: {
  children: ReactNode;
  /**
   * Trình duyệt có cookie phiên hay không (xác định sẵn ở máy chủ). Không có
   * cookie thì mở thẳng màn đăng nhập, không cần chờ gọi `/api/auth/toi`.
   */
  coPhien?: boolean;
}) {
  const [nguoiDung, setNguoiDung] = useState<NguoiDungCongKhai | null>(null);
  const [settings, setSettings] = useState<Settings>({
    tenDonVi: "",
    diaChi: "",
    nguoiLapPhieu: "",
    soNgayGiuThungRac: 0,
    mauIn: MAU_IN_MAC_DINH,
    mauInThieu: MAU_IN_THIEU_MAC_DINH,
  });
  const [dangKhoiDong, setDangKhoiDong] = useState(coPhien);
  const [loi, setLoi] = useState("");

  const napLai = useCallback(async () => {
    try {
      const kq = await apiClient.toi();
      setNguoiDung(kq.nguoiDung);
      setSettings(kq.caiDat);
      setLoi("");
    } catch (e) {
      // 401 là chưa đăng nhập, không phải lỗi hệ thống
      if (e instanceof LoiApi && e.ma === 401) {
        setNguoiDung(null);
        setLoi("");
      } else {
        setLoi((e as Error).message);
      }
    } finally {
      setDangKhoiDong(false);
    }
  }, []);

  const capNhatSettings = useCallback(async (s: Partial<Settings>) => {
    const kq = await apiClient.luuSettings(s);
    setSettings(kq.settings);
  }, []);

  const datNguoiDung = useCallback((nd: NguoiDungCongKhai | null) => {
    setNguoiDung(nd);
  }, []);

  const coQuyen = useCallback((q: Quyen) => Boolean(nguoiDung?.quyen.includes(q)), [nguoiDung]);

  const [coDuLieuChuaLuu, setCoDuLieuChuaLuu] = useState(false);
  const datCoDuLieuChuaLuu = useCallback((dirty: boolean) => {
    setCoDuLieuChuaLuu(dirty);
  }, []);

  // Kiểm tra phiên đăng nhập một lần khi mở ứng dụng (chỉ khi có cookie phiên)
  useNap(coPhien ? napLai : khongNap);

  const value = useMemo<StoreValue>(
    () => ({
      nguoiDung,
      settings,
      dangKhoiDong,
      loi,
      napLai,
      capNhatSettings,
      coQuyen,
      datNguoiDung,
      coDuLieuChuaLuu,
      datCoDuLieuChuaLuu,
    }),
    [
      nguoiDung,
      settings,
      dangKhoiDong,
      loi,
      napLai,
      capNhatSettings,
      coQuyen,
      datNguoiDung,
      coDuLieuChuaLuu,
      datCoDuLieuChuaLuu,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore phải dùng bên trong StoreProvider");
  return ctx;
}

/** Tiện dụng: lấy thẳng hàm kiểm tra quyền. */
export function useQuyen() {
  return useStore().coQuyen;
}
