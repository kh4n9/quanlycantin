import fs from "node:fs";
import path from "node:path";
import { COL, KHONG_LAY_ID, getDb } from "./mongo";
import { QUYEN_DAY_DU } from "./quyen";
import {
  MAU_IN_MAC_DINH,
  MAU_IN_THIEU_MAC_DINH,
  chuanHoaMauIn,
  chuanHoaMauInThieu,
} from "./mau-in";
import { bamMatKhau } from "./auth";
import { danhDauDuLieuDoi, nhoTheoDuLieu } from "./bo-nho-server";
import { ngayVN } from "./format";
import type { CanPhamGoiY, LineItem, LineInput, Order, Product, Settings } from "./types";

/* ============================ Khởi tạo ============================ */

let daKhoiTao: Promise<void> | null = null;

/** Tạo chỉ mục, tài khoản quản trị đầu tiên và chuyển dữ liệu cũ nếu cần. */
export function khoiTao(): Promise<void> {
  if (!daKhoiTao) {
    daKhoiTao = chayKhoiTao().catch((e) => {
      daKhoiTao = null; // lần sau thử lại
      throw e;
    });
  }
  return daKhoiTao;
}

async function chayKhoiTao(): Promise<void> {
  const db = await getDb();

  await Promise.all([
    db.collection(COL.nguoiDung).createIndex({ tenDangNhap: 1 }, { unique: true }),
    db.collection(COL.nguoiDung).createIndex({ id: 1 }, { unique: true }),
    db.collection(COL.sanPham).createIndex({ id: 1 }, { unique: true }),
    // Kiểm trùng mã hàng chạy trên mọi lần thêm/sửa mặt hàng
    db.collection(COL.sanPham).createIndex({ ma: 1 }),
    db.collection(COL.phieuBan).createIndex({ id: 1 }, { unique: true }),
    db.collection(COL.phieuBan).createIndex({ hoTen: 1 }),
    // Đúng thứ tự sắp của danh sách phiếu: ngày mới trước, cùng ngày thì mới tạo trước.
    // Cũng phục vụ mọi truy vấn chỉ lọc theo ngày (chỉ mục ghép dùng được phần đầu).
    db.collection(COL.phieuBan).createIndex({ ngay: -1, createdAt: -1 }),
    // Lọc phiếu còn dùng / trong thùng rác rồi sắp theo ngày
    db.collection(COL.phieuBan).createIndex({ xoaLuc: 1, ngay: -1, createdAt: -1 }),
    // Kiểm một mặt hàng đã lên phiếu chưa trước khi cho xoá
    db.collection(COL.phieuBan).createIndex({ "items.productId": 1 }),
    // Mỗi ngày không có hai phiếu cùng số thứ tự. Phiếu chưa được đánh số
    // (soThuTu < 1) nằm ngoài chỉ mục nên dữ liệu cũ không làm hỏng chỉ mục.
    db
      .collection(COL.phieuBan)
      .createIndex(
        { ngay: 1, soThuTu: 1 },
        { unique: true, partialFilterExpression: { soThuTu: { $gte: 1 } } },
      )
      .catch((e) => console.warn("[db] Không tạo được chỉ mục số thứ tự trong ngày:", (e as Error).message)),
    db.collection(COL.nhatKy).createIndex({ id: 1 }, { unique: true }),
    db.collection(COL.nhatKy).createIndex({ luc: -1 }),
    db.collection(COL.nhatKy).createIndex({ ngay: -1 }),
    db.collection(COL.nhatKy).createIndex({ loai: 1 }),
  ]);

  await taoQuanTriDauTien();
  await capQuyenPhatHangCu();
  await capQuyenHangThieuCu();
  await chuyenDuLieuTuFileJson();
  // Đánh số bù cho phiếu cũ không được phép chặn cả ứng dụng: lỗi ở đây chỉ ghi
  // log và để lần khởi động sau làm tiếp.
  try {
    const daDanhSo = await danhSoThuTuPhieuCu();
    if (daDanhSo > 0) console.log(`[db] Đã đánh số thứ tự trong ngày cho ${daDanhSo} phiếu cũ`);
  } catch (e) {
    console.warn("[db] Không đánh số thứ tự cho phiếu cũ được:", (e as Error).message);
  }

  const daDon = await donThungRacQuaHan();
  if (daDon > 0) console.log(`[db] Đã tự xoá ${daDon} phiếu quá hạn lưu trong thùng rác`);
}

/**
 * Chưa có tài khoản nào thì tạo sẵn một tài khoản quản trị
 * với tên đăng nhập và mật khẩu đều là "admin".
 */
async function taoQuanTriDauTien(): Promise<void> {
  const db = await getDb();
  const dem = await db.collection(COL.nguoiDung).countDocuments();
  if (dem > 0) return;

  await db.collection(COL.nguoiDung).insertOne({
    id: newId("nd"),
    tenDangNhap: "admin",
    hoTen: "Quản trị viên",
    quyen: QUYEN_DAY_DU,
    dangHoatDong: true,
    phaiDoiMatKhau: true,
    matKhauHash: await bamMatKhau("admin"),
    lanDangNhapCuoi: "",
    lanHoatDong: "",
    trangDangXem: "",
    thietBi: "",
    createdAt: new Date().toISOString(),
  });
  console.log("[db] Đã tạo tài khoản quản trị mặc định: admin / admin");
}

/**
 * Cấp quyền Phát hàng cho tài khoản cũ — chạy đúng một lần.
 *
 * Trước khi tách thành quyền riêng, màn Phát hàng nằm sau quyền Xem báo cáo.
 * Những ai đã xem được báo cáo vẫn giữ nguyên khả năng in danh sách phát. Có
 * mốc trong bảng cấu hình để không cấp lại sau khi quản trị viên chủ động bỏ.
 */
async function capQuyenPhatHangCu(): Promise<void> {
  const db = await getDb();
  const moc = { khoa: "da_cap_quyen_phat_hang" };
  if (await db.collection(COL.cauHinh).findOne(moc)) return;

  const kq = await db
    .collection(COL.nguoiDung)
    .updateMany(
      { $and: [{ quyen: "xem_bao_cao" }, { quyen: { $ne: "phat_hang" } }] },
      { $addToSet: { quyen: "phat_hang" } },
    );
  await db
    .collection(COL.cauHinh)
    .updateOne(
      moc,
      { $setOnInsert: { ...moc, luc: new Date().toISOString() } },
      { upsert: true },
    );
  if (kq.modifiedCount > 0) {
    console.log(`[db] Đã cấp quyền Phát hàng cho ${kq.modifiedCount} tài khoản cũ`);
  }
}

/**
 * Cấp quyền Hàng thiếu / Bù hàng cho tài khoản cũ — chạy đúng một lần.
 *
 * Trước khi tách thành quyền riêng, màn Hàng thiếu và thao tác bù hàng nằm sau
 * quyền Xem phiếu / Sửa phiếu. Giữ nguyên khả năng cho những tài khoản đã có
 * các quyền đó; quản trị viên vẫn có thể bỏ lại sau này nhờ mốc trong cấu hình.
 */
async function capQuyenHangThieuCu(): Promise<void> {
  const db = await getDb();
  const moc = { khoa: "da_cap_quyen_hang_thieu" };
  if (await db.collection(COL.cauHinh).findOne(moc)) return;

  const nguoiDung = db.collection(COL.nguoiDung);
  const themXem = await nguoiDung.updateMany(
    { $and: [{ quyen: "xem_phieu" }, { quyen: { $ne: "xem_hang_thieu" } }] },
    { $addToSet: { quyen: "xem_hang_thieu" } },
  );
  const themBu = await nguoiDung.updateMany(
    { $and: [{ quyen: "sua_phieu" }, { quyen: { $ne: "bu_hang" } }] },
    { $addToSet: { quyen: "bu_hang" } },
  );
  await db
    .collection(COL.cauHinh)
    .updateOne(
      moc,
      { $setOnInsert: { ...moc, luc: new Date().toISOString() } },
      { upsert: true },
    );
  if (themXem.modifiedCount > 0 || themBu.modifiedCount > 0) {
    console.log(
      `[db] Đã cấp quyền Hàng thiếu cho ${themXem.modifiedCount} tài khoản, ` +
        `quyền Bù hàng cho ${themBu.modifiedCount} tài khoản cũ`,
    );
  }
}

/**
 * Lần đầu chạy với cơ sở dữ liệu trống: chuyển mặt hàng và phiếu bán từ file
 * data/db.json (bản lưu cũ) lên MongoDB. File cũ được giữ nguyên làm bản sao.
 */
async function chuyenDuLieuTuFileJson(): Promise<void> {
  const db = await getDb();
  const daCoSanPham = await db.collection(COL.sanPham).countDocuments();
  if (daCoSanPham > 0) return;

  const fileCu = path.join(process.cwd(), "data", "db.json");
  if (!fs.existsSync(fileCu)) return;

  try {
    const cu = JSON.parse(fs.readFileSync(fileCu, "utf8")) as {
      products?: Product[];
      orders?: Order[];
      settings?: Settings;
    };
    const sanPham = cu.products ?? [];
    const phieu = cu.orders ?? [];
    if (sanPham.length === 0 && phieu.length === 0) return;

    if (sanPham.length) await db.collection(COL.sanPham).insertMany(sanPham);
    if (phieu.length) await db.collection(COL.phieuBan).insertMany(phieu);
    if (sanPham.length || phieu.length) danhDauDuLieuDoi();
    if (cu.settings) await luuCaiDat(cu.settings);

    // Đánh số phiếu tiếp nối đúng theo dữ liệu vừa chuyển
    const theoNam = new Map<string, number>();
    for (const o of phieu) {
      const nam = (o.ngay || "").slice(0, 4);
      const so = Number((o.soPhieu || "").split("-").pop()) || 0;
      if (nam) theoNam.set(nam, Math.max(theoNam.get(nam) ?? 0, so));
    }
    for (const [nam, so] of theoNam) {
      await db
        .collection<DocBoDem>(COL.dem)
        .updateOne({ _id: `phieu_ban_${nam}` }, { $max: { giaTri: so } }, { upsert: true });
    }

    console.log(`[db] Đã chuyển ${sanPham.length} mặt hàng và ${phieu.length} phiếu bán từ data/db.json lên MongoDB`);
  } catch (e) {
    console.error("[db] Không chuyển được dữ liệu cũ từ data/db.json:", (e as Error).message);
  }
}

export function newId(tienTo = "id"): string {
  return `${tienTo}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Bảng đếm dùng _id kiểu chuỗi, ví dụ "phieu_ban_2026". */
type DocBoDem = { _id: string; giaTri: number };

/** Những phiếu chưa được đánh số thứ tự trong ngày. */
const THIEU_SO_THU_TU = {
  $or: [{ soThuTu: { $exists: false } }, { soThuTu: null }, { soThuTu: { $lt: 1 } }],
};

/**
 * Đánh số thứ tự trong ngày cho những phiếu lập trước khi có tính năng này.
 *
 * Mỗi ngày đánh lại từ 1 theo thứ tự lập phiếu (createdAt), nhảy qua những số
 * đã có phiếu khác trong ngày dùng. Chạy ở mỗi lần khởi động nhưng chỉ đụng tới
 * phiếu còn thiếu số, nên từ lần thứ hai trở đi gần như không tốn gì.
 */
async function danhSoThuTuPhieuCu(): Promise<number> {
  const db = await getDb();
  const boSung = await db
    .collection(COL.phieuBan)
    .find(THIEU_SO_THU_TU, { projection: { _id: 1, ngay: 1, createdAt: 1 } })
    .sort({ ngay: 1, createdAt: 1, _id: 1 })
    .toArray();
  if (boSung.length === 0) return 0;

  // Số đã dùng của từng ngày, để phiếu cũ không đè lên số của phiếu mới hơn
  const daCo = await db
    .collection(COL.phieuBan)
    .find({ soThuTu: { $gte: 1 } }, { projection: { ngay: 1, soThuTu: 1 } })
    .toArray();
  const daDung = new Map<string, Set<number>>();
  for (const doc of daCo) {
    const ngay = String(doc.ngay ?? "");
    if (!daDung.has(ngay)) daDung.set(ngay, new Set());
    daDung.get(ngay)?.add(Math.round(Number(doc.soThuTu) || 0));
  }

  const capNhat = boSung.map((doc) => {
    const ngay = String(doc.ngay ?? "");
    const dung = daDung.get(ngay) ?? new Set<number>();
    let so = 1;
    while (dung.has(so)) so += 1;
    dung.add(so);
    daDung.set(ngay, dung);
    return {
      updateOne: {
        // Lọc lại điều kiện "chưa có số" ngay lúc ghi: nếu một máy chủ khác vừa
        // khởi động và đánh số trước thì lần ghi này không đè lên số đó.
        filter: { _id: doc._id, ...THIEU_SO_THU_TU },
        update: { $set: { soThuTu: so } },
      },
    };
  });

  try {
    // ordered: false để phiếu nào ghi được thì ghi, phiếu trùng số của máy chủ
    // khác để lần khởi động sau đánh tiếp thay vì hỏng cả mẻ.
    await db.collection(COL.phieuBan).bulkWrite(capNhat, { ordered: false });
    danhDauDuLieuDoi();
  } catch (e) {
    console.warn("[db] Đánh số thứ tự phiếu cũ chưa trọn:", (e as Error).message);
  }
  return capNhat.length;
}

/* ============================ Mặt hàng ============================ */

export function laySanPham(): Promise<Product[]> {
  return nhoTheoDuLieu("san-pham", 30_000, async () => {
    const db = await getDb();
    return (await db.collection(COL.sanPham).find({}, KHONG_LAY_ID).toArray()) as unknown as Product[];
  });
}

export async function timSanPham(id: string): Promise<Product | null> {
  const db = await getDb();
  const doc = await db.collection(COL.sanPham).findOne({ id }, KHONG_LAY_ID);
  return (doc as unknown as Product) ?? null;
}

export async function themSanPham(sp: Product): Promise<Product> {
  const db = await getDb();
  await db.collection(COL.sanPham).insertOne({ ...sp });
  danhDauDuLieuDoi();
  return sp;
}

export async function suaSanPham(id: string, patch: Partial<Product>): Promise<Product | null> {
  const db = await getDb();
  await db.collection(COL.sanPham).updateOne({ id }, { $set: patch });
  danhDauDuLieuDoi();
  return timSanPham(id);
}

export async function xoaSanPham(id: string): Promise<void> {
  const db = await getDb();
  await db.collection(COL.sanPham).deleteOne({ id });
  danhDauDuLieuDoi();
}

export async function sanPhamDaLenPhieu(id: string): Promise<boolean> {
  const db = await getDb();
  return (await db.collection(COL.phieuBan).countDocuments({ "items.productId": id }, { limit: 1 })) > 0;
}

/* ============================ Phiếu bán ============================ */

/** Sinh số phiếu dạng PB-2026-0001. Bộ đếm tăng nguyên tử nên nhiều người cùng lập phiếu vẫn không trùng số. */
export async function soPhieuMoi(ngay: string): Promise<string> {
  const nam = (ngay || new Date().toISOString()).slice(0, 4);
  const db = await getDb();
  const kq = await db
    .collection<DocBoDem>(COL.dem)
    .findOneAndUpdate(
      { _id: `phieu_ban_${nam}` },
      { $inc: { giaTri: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  const so = Number(kq?.giaTri ?? 1);
  return `PB-${nam}-${String(so).padStart(4, "0")}`;
}

/**
 * Số thứ tự còn trống nhỏ nhất trong một ngày — bắt đầu dò từ 1 và nhảy qua
 * những số đã có phiếu dùng. Nhờ vậy phiếu mới lấp vào chỗ trống nhỏ nhất chứ
 * không phải số lớn nhất + 1.
 *
 * Phiếu đang nằm trong thùng rác vẫn tính là đã dùng số: phục hồi phiếu sẽ
 * không bị trùng số với phiếu lập sau.
 */
export async function soThuTuConTrong(ngay: string, boQuaId = ""): Promise<number> {
  const db = await getDb();
  const dieuKien: Record<string, unknown> = { ngay: String(ngay || "") };
  if (boQuaId) dieuKien.id = { $ne: boQuaId };
  const ds = await db
    .collection(COL.phieuBan)
    .find(dieuKien, { projection: { soThuTu: 1 } })
    .toArray();
  const daDung = new Set(ds.map((d) => Math.round(Number(d.soThuTu) || 0)));
  let so = 1;
  while (daDung.has(so)) so += 1;
  return so;
}

/** Số thứ tự đã có phiếu khác trong cùng ngày dùng chưa. */
async function soThuTuDaDung(ngay: string, soThuTu: number, boQuaId = ""): Promise<boolean> {
  const db = await getDb();
  const dieuKien: Record<string, unknown> = { ngay: String(ngay || ""), soThuTu };
  if (boQuaId) dieuKien.id = { $ne: boQuaId };
  return (await db.collection(COL.phieuBan).countDocuments(dieuKien, { limit: 1 })) > 0;
}

/** Lỗi trùng khoá của MongoDB, thường là hai phiếu cùng lấy một số thứ tự trong ngày. */
export function laLoiTrungKhoa(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: number }).code === 11000;
}

/**
 * Chọn số thứ tự cho một phiếu.
 *
 * `yeuCau` là số người dùng nhập tay; để trống hoặc <= 0 nghĩa là lấy số còn
 * trống nhỏ nhất trong ngày. `boQuaId` là phiếu đang sửa — không tính chính nó
 * khi kiểm trùng.
 */
export async function chonSoThuTu(ngay: string, yeuCau?: number | null, boQuaId = ""): Promise<number> {
  const nhapTay = Math.round(Number(yeuCau) || 0);
  if (nhapTay <= 0) return soThuTuConTrong(ngay, boQuaId);
  if (await soThuTuDaDung(ngay, nhapTay, boQuaId)) {
    throw new Error(`Số thứ tự ${nhapTay} đã có phiếu khác dùng trong ngày ${ngayVN(ngay) || ngay}`);
  }
  return nhapTay;
}

export type LocPhieu = { tu?: string; den?: string; hoTen?: string };

/** Bù các trường thêm sau cho những phiếu lập trước khi có tính năng đó. */
function chuanHoaPhieu(doc: Record<string, unknown>): Order {
  const items = ((doc.items as LineItem[] | undefined) ?? []).map((i) => ({
    ...i,
    thieu: Math.max(0, Math.round(Number(i.thieu) || 0)),
    bu: Array.isArray(i.bu) ? i.bu : [],
  }));
  return {
    ...(doc as unknown as Order),
    items,
    soThuTu: Math.max(0, Math.round(Number(doc.soThuTu) || 0)),
    kiemLuc: String(doc.kiemLuc ?? ""),
    kiemBoi: String(doc.kiemBoi ?? ""),
    kiemGhiChu: String(doc.kiemGhiChu ?? ""),
    xoaLuc: String(doc.xoaLuc ?? ""),
    xoaBoi: String(doc.xoaBoi ?? ""),
    lyDoXoa: String(doc.lyDoXoa ?? ""),
  };
}

/**
 * Điều kiện lọc phiếu còn dùng và phiếu trong thùng rác.
 * Dạng `$in: ["", null]` khớp cả trường chưa tồn tại (phiếu lập trước khi có
 * thùng rác) vì MongoDB coi trường thiếu như null — tương đương `$or` cũ nhưng
 * chỉ mục theo `xoaLuc` dùng được.
 */
const CHUA_XOA = { xoaLuc: { $in: ["", null] } };
const DA_XOA = { xoaLuc: { $nin: ["", null] } };

export function layPhieuBan(loc: LocPhieu = {}): Promise<Order[]> {
  const khoa = `phieu-ban|${loc.tu ?? ""}|${loc.den ?? ""}|${(loc.hoTen ?? "").trim().toLowerCase()}`;
  return nhoTheoDuLieu(khoa, 20_000, async () => {
    const db = await getDb();
    const dieuKien: Record<string, unknown> = {};
    if (loc.tu || loc.den) {
      const khoang: Record<string, string> = {};
      if (loc.tu) khoang.$gte = loc.tu;
      if (loc.den) khoang.$lte = loc.den;
      dieuKien.ngay = khoang;
    }
    if (loc.hoTen) {
      dieuKien.hoTen = new RegExp(`^${loc.hoTen.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    }
    // Phiếu trong thùng rác không bao giờ lọt vào danh sách đang dùng
    const ds = await db
      .collection(COL.phieuBan)
      .find({ $and: [dieuKien, CHUA_XOA] }, KHONG_LAY_ID)
      .sort({ ngay: -1, createdAt: -1 })
      .toArray();
    return (ds as Record<string, unknown>[]).map(chuanHoaPhieu);
  });
}

/** Đếm số phiếu trong thùng rác mà không kéo nội dung phiếu về. */
export function demThungRac(): Promise<number> {
  return nhoTheoDuLieu("dem-thung-rac", 15_000, async () => {
    const db = await getDb();
    return db.collection(COL.phieuBan).countDocuments(DA_XOA);
  });
}

/** Danh sách phiếu đang nằm trong thùng rác, mới xoá lên đầu. */
export async function layThungRac(): Promise<Order[]> {
  const db = await getDb();
  const ds = await db
    .collection(COL.phieuBan)
    .find(DA_XOA, KHONG_LAY_ID)
    .sort({ xoaLuc: -1 })
    .toArray();
  return (ds as Record<string, unknown>[]).map(chuanHoaPhieu);
}

/**
 * Đếm số mặt hàng và số phiếu đang dùng mà không kéo nội dung về.
 *
 * Trang Cài đặt chỉ cần hai con số này; trước đây nó tải nguyên danh sách phiếu
 * kèm mọi dòng hàng chỉ để lấy `.length`.
 */
export async function demDuLieu(): Promise<{ soHang: number; soPhieu: number }> {
  const db = await getDb();
  const [soHang, soPhieu] = await Promise.all([
    db.collection(COL.sanPham).countDocuments(),
    db.collection(COL.phieuBan).countDocuments(CHUA_XOA),
  ]);
  return { soHang, soPhieu };
}

export async function timPhieuBan(id: string): Promise<Order | null> {
  const db = await getDb();
  const doc = await db.collection(COL.phieuBan).findOne({ id }, KHONG_LAY_ID);
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

/** Đánh dấu phiếu đã kiểm (kèm ghi chú nếu có sai sót). */
export async function danhDauDaKiem(id: string, nguoiKiem: string, ghiChu: string): Promise<Order | null> {
  const db = await getDb();
  const doc = await db.collection(COL.phieuBan).findOneAndUpdate(
    { id },
    { $set: { kiemLuc: new Date().toISOString(), kiemBoi: nguoiKiem, kiemGhiChu: ghiChu } },
    { ...KHONG_LAY_ID, returnDocument: "after" },
  );
  if (doc) danhDauDuLieuDoi();
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

/** Bỏ đánh dấu đã kiểm. */
export async function boDanhDauKiem(id: string): Promise<Order | null> {
  const db = await getDb();
  const doc = await db
    .collection(COL.phieuBan)
    .findOneAndUpdate(
      { id },
      { $set: { kiemLuc: "", kiemBoi: "", kiemGhiChu: "" } },
      { ...KHONG_LAY_ID, returnDocument: "after" },
    );
  if (doc) danhDauDuLieuDoi();
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

export async function themPhieuBan(o: Order): Promise<Order> {
  const db = await getDb();
  await db.collection(COL.phieuBan).insertOne({ ...o });
  danhDauDuLieuDoi();
  return o;
}

export async function suaPhieuBan(id: string, patch: Partial<Order>): Promise<Order | null> {
  const db = await getDb();
  const doc = await db
    .collection(COL.phieuBan)
    .findOneAndUpdate({ id }, { $set: patch }, { ...KHONG_LAY_ID, returnDocument: "after" });
  if (doc) danhDauDuLieuDoi();
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

/** Chuyển phiếu vào thùng rác kèm lý do. Dữ liệu vẫn còn, phục hồi được. */
export async function xoaPhieuBan(id: string, nguoiXoa: string, lyDo: string): Promise<Order | null> {
  const db = await getDb();
  const doc = await db
    .collection(COL.phieuBan)
    .findOneAndUpdate(
      { id },
      { $set: { xoaLuc: new Date().toISOString(), xoaBoi: nguoiXoa, lyDoXoa: lyDo } },
      { ...KHONG_LAY_ID, returnDocument: "after" },
    );
  if (doc) danhDauDuLieuDoi();
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

/** Lấy phiếu ra khỏi thùng rác. */
export async function phucHoiPhieuBan(id: string): Promise<Order | null> {
  const db = await getDb();
  const doc = await db
    .collection(COL.phieuBan)
    .findOneAndUpdate(
      { id },
      { $set: { xoaLuc: "", xoaBoi: "", lyDoXoa: "" } },
      { ...KHONG_LAY_ID, returnDocument: "after" },
    );
  if (doc) danhDauDuLieuDoi();
  return doc ? chuanHoaPhieu(doc as Record<string, unknown>) : null;
}

/**
 * Ghi nhận số lượng còn thiếu của từng dòng hàng trên phiếu.
 * Không cho đặt số thiếu nhỏ hơn số đã bù, nếu không công nợ sẽ thành số âm.
 */
export async function ghiThieuHang(id: string, dsThieu: Record<string, number>): Promise<Order | null> {
  const db = await getDb();
  const phieu = await timPhieuBan(id);
  if (!phieu) return null;

  const items = phieu.items.map((i) => {
    if (!(i.productId in dsThieu)) return i;
    const soLuong = Math.max(0, Math.round(Number(dsThieu[i.productId]) || 0));
    if (soLuong > i.soLuong) {
      throw new Error(`"${i.ten}" chỉ có ${i.soLuong} ${i.donViTinh} trên phiếu, không thể thiếu ${soLuong}`);
    }
    const daBuRoi = (i.bu ?? []).reduce((s, b) => s + (Number(b.soLuong) || 0), 0);
    if (soLuong < daBuRoi) {
      throw new Error(`"${i.ten}" đã bù ${daBuRoi} ${i.donViTinh}, không thể đặt thiếu ít hơn`);
    }
    return { ...i, thieu: soLuong };
  });

  await db.collection(COL.phieuBan).updateOne({ id }, { $set: { items } });
  danhDauDuLieuDoi();
  return timPhieuBan(id);
}

/** Ghi một lần bù hàng cho phần còn thiếu. */
export async function ghiBuHang(
  id: string,
  dsBu: Record<string, number>,
  ngay: string,
  ghiChu: string,
  nguoiBu: string,
): Promise<Order | null> {
  const db = await getDb();
  const phieu = await timPhieuBan(id);
  if (!phieu) return null;

  const items = phieu.items.map((i) => {
    if (!(i.productId in dsBu)) return i;
    const soLuong = Math.round(Number(dsBu[i.productId]) || 0);
    if (soLuong <= 0) return i;

    const daBuRoi = (i.bu ?? []).reduce((s, b) => s + (Number(b.soLuong) || 0), 0);
    const conLai = Math.max(0, i.thieu - daBuRoi);
    if (soLuong > conLai) {
      throw new Error(`"${i.ten}" chỉ còn thiếu ${conLai} ${i.donViTinh}, không thể bù ${soLuong}`);
    }
    return {
      ...i,
      bu: [...(i.bu ?? []), { soLuong, ngay, ghiChu, boi: nguoiBu }],
    };
  });

  await db.collection(COL.phieuBan).updateOne({ id }, { $set: { items } });
  danhDauDuLieuDoi();
  return timPhieuBan(id);
}

/**
 * Sửa một lần bù hàng đã ghi (bù nhầm số lượng, ngày hoặc ghi chú).
 *
 * `viTri` là chỉ số của lần bù trong `items[].bu` tại thời điểm đọc. Tổng các
 * lần bù sau khi sửa vẫn không được vượt quá số lượng còn thiếu của dòng hàng,
 * nếu không công nợ sẽ thành số âm.
 */
export async function suaLanBuHang(
  id: string,
  productId: string,
  viTri: number,
  moi: { soLuong: number; ngay: string; ghiChu: string },
): Promise<Order | null> {
  const db = await getDb();
  const phieu = await timPhieuBan(id);
  if (!phieu) return null;

  const item = phieu.items.find((i) => i.productId === productId);
  if (!item) throw new Error("Không tìm thấy mặt hàng trên phiếu");
  const bu = item.bu ?? [];
  if (!Number.isInteger(viTri) || viTri < 0 || viTri >= bu.length) {
    throw new Error("Không tìm thấy lần bù cần sửa");
  }

  const soLuong = Math.round(Number(moi.soLuong) || 0);
  if (soLuong <= 0) throw new Error("Số lượng bù phải lớn hơn 0");

  // Tổng các lần bù khác, để biết lần này còn được sửa lên tối đa bao nhiêu.
  const daBuKhac = bu.reduce((s, b, k) => (k === viTri ? s : s + (Number(b.soLuong) || 0)), 0);
  const conLai = Math.max(0, (Number(item.thieu) || 0) - daBuKhac);
  if (soLuong > conLai) {
    throw new Error(`"${item.ten}" chỉ còn thiếu ${conLai} ${item.donViTinh}, không thể bù ${soLuong}`);
  }

  const items = phieu.items.map((i) => {
    if (i.productId !== productId) return i;
    const ds = [...(i.bu ?? [])];
    // Giữ nguyên người bù ban đầu; người sửa được ghi ở nhật ký.
    ds[viTri] = { ...ds[viTri], soLuong, ngay: moi.ngay, ghiChu: moi.ghiChu };
    return { ...i, bu: ds };
  });

  await db.collection(COL.phieuBan).updateOne({ id }, { $set: { items } });
  danhDauDuLieuDoi();
  return timPhieuBan(id);
}

/** Xoá một lần bù hàng đã ghi nhầm. */
export async function xoaLanBuHang(
  id: string,
  productId: string,
  viTri: number,
): Promise<Order | null> {
  const db = await getDb();
  const phieu = await timPhieuBan(id);
  if (!phieu) return null;

  const item = phieu.items.find((i) => i.productId === productId);
  if (!item) throw new Error("Không tìm thấy mặt hàng trên phiếu");
  if (!Number.isInteger(viTri) || viTri < 0 || viTri >= (item.bu ?? []).length) {
    throw new Error("Không tìm thấy lần bù cần xoá");
  }

  const items = phieu.items.map((i) =>
    i.productId === productId ? { ...i, bu: (i.bu ?? []).filter((_, k) => k !== viTri) } : i,
  );

  await db.collection(COL.phieuBan).updateOne({ id }, { $set: { items } });
  danhDauDuLieuDoi();
  return timPhieuBan(id);
}

/** Xoá hẳn khỏi cơ sở dữ liệu. Không hoàn tác được. */
export async function xoaVinhVienPhieuBan(id: string): Promise<Order | null> {
  const db = await getDb();
  const phieu = await timPhieuBan(id);
  if (!phieu) return null;
  await db.collection(COL.phieuBan).deleteOne({ id });
  danhDauDuLieuDoi();
  return phieu;
}

/**
 * Danh sách can phạm suy ra từ các phiếu bán đã lập, dùng cho ô gợi ý.
 * Gộp theo họ tên (không phân biệt hoa thường, khoảng trắng thừa).
 */
export function danhSachCanPham(): Promise<CanPhamGoiY[]> {
  return nhoTheoDuLieu("danh-sach-can-pham", 30_000, async () => {
    const db = await getDb();
    const ds = await db
      .collection(COL.phieuBan)
      .aggregate([
        { $match: CHUA_XOA },
        // Chỉ giữ các trường cần cho việc gom nhóm: bỏ mảng `items` (phần lớn dung
        // lượng mỗi phiếu) trước khi sắp xếp và gom để đỡ bộ nhớ và băng thông.
        { $project: { _id: 0, hoTen: 1, namSinh: 1, buongGiam: 1, ngay: 1, createdAt: 1 } },
        { $sort: { ngay: 1, createdAt: 1 } },
        {
          $group: {
            _id: {
              $toLower: { $trim: { input: { $replaceAll: { input: "$hoTen", find: "  ", replacement: " " } } } },
            },
            hoTen: { $last: "$hoTen" },
            namSinh: { $last: "$namSinh" },
            buongGiam: { $last: "$buongGiam" },
            soLan: { $sum: 1 },
            lanCuoi: { $last: "$ngay" },
          },
        },
        { $project: { _id: 0 } },
        { $sort: { lanCuoi: -1 } },
      ])
      .toArray();

    return (ds as unknown as CanPhamGoiY[]).map((c) => ({
      hoTen: String(c.hoTen ?? "").trim(),
      namSinh: Number(c.namSinh) || 0,
      buongGiam: String(c.buongGiam ?? ""),
      soLan: Number(c.soLan) || 0,
      lanCuoi: String(c.lanCuoi ?? ""),
    }));
  });
}

/* ============================ Sổ đếm & cài đặt ============================ */

/** Xoá sạch mặt hàng và phiếu bán, giữ lại tài khoản và thông tin đơn vị. */
export async function xoaHetDuLieu(): Promise<{ soHang: number; soPhieu: number }> {
  const db = await getDb();
  const [soHang, soPhieu] = await Promise.all([
    db.collection(COL.sanPham).countDocuments(),
    db.collection(COL.phieuBan).countDocuments(),
  ]);
  await Promise.all([db.collection(COL.sanPham).deleteMany({}), db.collection(COL.phieuBan).deleteMany({})]);
  await db.collection(COL.dem).deleteMany({});
  danhDauDuLieuDoi();
  return { soHang, soPhieu };
}

/** Mặc định không tự xoá — chỉ xoá khi người dùng đặt số ngày cụ thể. */
const CAI_DAT_MAC_DINH: Settings = {
  tenDonVi: "",
  diaChi: "",
  nguoiLapPhieu: "",
  soNgayGiuThungRac: 0,
  mauIn: MAU_IN_MAC_DINH,
  mauInThieu: MAU_IN_THIEU_MAC_DINH,
};

export function layCaiDat(): Promise<Settings> {
  return nhoTheoDuLieu("cai-dat", 30_000, async () => {
    const db = await getDb();
    const doc = await db.collection(COL.cauHinh).findOne({ khoa: "don_vi" }, { projection: { _id: 0 } });
    if (!doc) {
      return { ...CAI_DAT_MAC_DINH, mauIn: chuanHoaMauIn(null), mauInThieu: chuanHoaMauInThieu(null) };
    }
    return {
      tenDonVi: String(doc.tenDonVi ?? ""),
      diaChi: String(doc.diaChi ?? ""),
      nguoiLapPhieu: String(doc.nguoiLapPhieu ?? ""),
      soNgayGiuThungRac: Math.max(0, Math.round(Number(doc.soNgayGiuThungRac) || 0)),
      mauIn: chuanHoaMauIn(doc.mauIn),
      mauInThieu: chuanHoaMauInThieu(doc.mauInThieu),
    };
  });
}

export async function luuCaiDat(patch: Partial<Settings>): Promise<Settings> {
  const db = await getDb();
  const deLuu: Record<string, unknown> = { ...patch, khoa: "don_vi" };
  if (patch.soNgayGiuThungRac !== undefined) {
    deLuu.soNgayGiuThungRac = Math.max(0, Math.round(Number(patch.soNgayGiuThungRac) || 0));
  }
  // Chuẩn hoá mẫu in trước khi lưu để dữ liệu rác từ giao diện không lọt vào
  if (patch.mauIn !== undefined) deLuu.mauIn = chuanHoaMauIn(patch.mauIn);
  if (patch.mauInThieu !== undefined) deLuu.mauInThieu = chuanHoaMauInThieu(patch.mauInThieu);
  await db.collection(COL.cauHinh).updateOne({ khoa: "don_vi" }, { $set: deLuu }, { upsert: true });
  danhDauDuLieuDoi();
  return layCaiDat();
}

/**
 * Xoá vĩnh viễn những phiếu đã nằm trong thùng rác quá số ngày cho phép.
 *
 * Không có bộ hẹn giờ chạy nền nên việc dọn được kích hoạt khi mở thùng rác và
 * lúc máy chủ khởi động — đủ để thùng rác không phình ra theo thời gian.
 */
export async function donThungRacQuaHan(): Promise<number> {
  const { soNgayGiuThungRac } = await layCaiDat();
  if (soNgayGiuThungRac <= 0) return 0;

  const moc = new Date(Date.now() - soNgayGiuThungRac * 24 * 60 * 60 * 1000).toISOString();
  const db = await getDb();
  const kq = await db
    .collection(COL.phieuBan)
    // $nin loại phiếu chưa xoá, $lt lọc theo mốc thời gian — gộp chung một trường
    .deleteMany({ xoaLuc: { $nin: ["", null], $lt: moc } });
  if (kq.deletedCount > 0) danhDauDuLieuDoi();
  return kq.deletedCount;
}

/* ============================ Dòng hàng ============================ */

/**
 * Dựng danh sách dòng hàng từ dữ liệu người dùng gửi lên, kiểm tra mặt hàng có
 * tồn tại và tính lại thành tiền ở phía máy chủ.
 */
export async function dungDongHang(
  inputs: LineInput[],
  /**
   * Các dòng hàng cũ của phiếu (khi sửa phiếu). Số lượng thiếu và lịch sử bù
   * hàng được giữ lại theo mặt hàng — nếu không thì chỉ cần sửa một chi tiết nhỏ
   * là mất hết công nợ hàng thiếu của phiếu đó.
   */
  giuLai: LineItem[] = [],
): Promise<{ items: LineItem[]; tongTien: number }> {
  // Lấy một lượt mọi mặt hàng được nhắc tới thay vì hỏi cơ sở dữ liệu từng dòng.
  // Một phiếu mười món trước đây tốn mười lượt đi-về nối đuôi.
  const ids = [...new Set(inputs.map((input) => String(input.productId || "")))];
  const db = await getDb();
  const timThay = await db
    .collection(COL.sanPham)
    .find({ id: { $in: ids } }, KHONG_LAY_ID)
    .toArray();
  const theoId = new Map((timThay as unknown as Product[]).map((p) => [p.id, p]));

  const items: LineItem[] = [];
  for (const input of inputs) {
    const p = theoId.get(String(input.productId || ""));
    if (!p) throw new Error(`Không tìm thấy mặt hàng: ${input.productId}`);
    const soLuong = Math.round(Number(input.soLuong) || 0);
    if (soLuong <= 0) throw new Error(`Số lượng không hợp lệ cho "${p.ten}"`);
    const coGia = input.donGia !== undefined && input.donGia !== null && !Number.isNaN(Number(input.donGia));
    const donGia = coGia ? Math.max(0, Math.round(Number(input.donGia))) : p.giaBan;

    const cu = giuLai.find((x) => x.productId === p.id);
    items.push({
      productId: p.id,
      ma: p.ma,
      ten: p.ten,
      donViTinh: p.donViTinh,
      soLuong,
      donGia,
      thanhTien: soLuong * donGia,
      // Giảm số lượng trên phiếu thì phần thiếu cũng không thể vượt quá số mới
      thieu: Math.min(Math.max(0, Math.round(Number(cu?.thieu) || 0)), soLuong),
      bu: Array.isArray(cu?.bu) ? cu.bu : [],
    });
  }
  if (items.length === 0) throw new Error("Phiếu phải có ít nhất một mặt hàng");
  return { items, tongTien: items.reduce((s, i) => s + i.thanhTien, 0) };
}
