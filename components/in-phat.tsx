"use client";

import type { CSSProperties } from "react";
import { ngayVN, so } from "@/lib/format";
import type { DanhSachPhat, KieuDanhSachPhat } from "@/lib/phat-hang";

/** Kiểu vài ô dùng lại trong bảng in. */
const oDem = { textAlign: "center" as const };
const oSo = { textAlign: "right" as const };

/**
 * Bản in danh sách phát hàng.
 *
 * Phần đầu là bảng tổng hợp mặt hàng để soạn hàng từ kho; phần sau là danh sách
 * từng can phạm (hoặc từng món) kèm ô ký nhận — đem theo khi đi phát.
 */
export function PhieuPhat({
  phat,
  settings,
  tu,
  den,
  tieuDe,
  ghiChu,
  kieu,
  kemTongHop,
}: {
  phat: DanhSachPhat;
  settings: { tenDonVi: string; diaChi: string };
  tu: string;
  den: string;
  tieuDe: string;
  ghiChu: string;
  kieu: KieuDanhSachPhat;
  kemTongHop: boolean;
}) {
  const { nguoi, dong, mon, tong } = phat;

  return (
    <div className="phieu-in">
      <div style={{ textAlign: "center", lineHeight: 1.35 }}>
        <div style={{ fontWeight: 700, textTransform: "uppercase" }}>
          {settings.tenDonVi || "CĂN TIN PHẠM NHÂN"}
        </div>
        {settings.diaChi ? <div style={{ fontSize: "11pt" }}>{settings.diaChi}</div> : null}
      </div>
      <div style={{ height: 14 }} />

      <h1
        style={{
          textAlign: "center",
          fontSize: "16pt",
          fontWeight: 700,
          margin: 0,
          textTransform: "uppercase",
        }}
      >
        {tieuDe || "Danh sách phát hàng"}
      </h1>
      <div style={{ textAlign: "center", fontSize: "12pt", marginBottom: 2 }}>
        Từ {ngayVN(tu)} đến {ngayVN(den)}
      </div>
      <div style={{ textAlign: "center", fontSize: "11pt", marginBottom: 12 }}>
        {so(tong.soNguoi)} can phạm · {so(tong.soMatHang)} mặt hàng · {so(tong.soLuong)} đơn vị cần phát
      </div>
      {ghiChu ? (
        <div
          style={{
            textAlign: "center",
            fontStyle: "italic",
            fontSize: "11pt",
            marginTop: -6,
            marginBottom: 12,
          }}
        >
          {ghiChu}
        </div>
      ) : null}

      {kemTongHop && mon.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: "12.5pt", fontWeight: 700, margin: "0 0 4px" }}>
            Tổng hợp hàng cần phát
          </h2>
          <table>
            <thead>
              <tr>
                <th style={{ width: "8%" }}>STT</th>
                <th style={{ width: "18%" }}>Mã hàng</th>
                <th>Tên mặt hàng</th>
                <th style={{ width: "10%" }}>ĐVT</th>
                <th style={{ width: "14%" }}>Số lượng</th>
              </tr>
            </thead>
            <tbody>
              {mon.map((m, i) => (
                <tr key={m.productId}>
                  <td style={oDem}>{i + 1}</td>
                  <td style={{ ...oDem, fontFamily: "monospace", fontSize: "11pt" }}>{m.ma}</td>
                  <td>{m.ten}</td>
                  <td style={oDem}>{m.donViTinh}</td>
                  <td style={oSo}>{so(m.soLuong)}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={4} style={{ ...oSo, fontWeight: 700 }}>
                  TỔNG CỘNG
                </td>
                <td style={{ ...oSo, fontWeight: 700 }}>{so(tong.soLuong)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      <h2 style={{ fontSize: "12.5pt", fontWeight: 700, margin: "0 0 4px" }}>
        {kieu === "theo_mon" ? "Danh sách theo mặt hàng" : "Danh sách can phạm nhận hàng"}
      </h2>

      {kieu === "theo_nguoi" && <BangTheoNguoi nguoi={nguoi} tong={tong.soLuong} />}
      {kieu === "chi_tiet" && <BangChiTiet dong={dong} tong={tong.soLuong} />}
      {kieu === "theo_mon" && <BangTheoMon mon={mon} tong={tong.soLuong} />}

      <KhoiChuKy />
    </div>
  );
}

/* ------------------------------ Các kiểu bảng ------------------------------ */

function BangTheoNguoi({
  nguoi,
  tong,
}: {
  nguoi: DanhSachPhat["nguoi"];
  tong: number;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th style={{ width: "6%" }}>STT</th>
          <th style={{ width: "11%" }}>Buồng giam</th>
          <th style={{ width: "20%" }}>Họ và tên</th>
          <th>Các mặt hàng</th>
          <th style={{ width: "9%" }}>ĐVT</th>
          <th style={{ width: "9%" }}>Tổng SL</th>
          <th style={{ width: "11%" }}>Ký nhận</th>
        </tr>
      </thead>
      <tbody>
        {nguoi.map((n, i) => {
          const dvts = [...new Set(n.mon.map((m) => m.donViTinh).filter(Boolean))].join(", ");
          return (
            <tr key={n.khoa}>
              <td style={oDem}>{i + 1}</td>
              <td style={oDem}>{n.buongGiam || "—"}</td>
              <td>{n.hoTen}</td>
              <td style={{ fontSize: "11pt" }}>
                {n.mon.map((m) => `${m.ten} ×${so(m.soLuong)}`).join("; ")}
              </td>
              <td style={oDem}>{dvts}</td>
              <td style={oSo}>{so(n.tong)}</td>
              <td />
            </tr>
          );
        })}
        <tr>
          <td colSpan={5} style={{ ...oSo, fontWeight: 700 }}>
            TỔNG CỘNG
          </td>
          <td style={{ ...oSo, fontWeight: 700 }}>{so(tong)}</td>
          <td />
        </tr>
      </tbody>
    </table>
  );
}

function BangChiTiet({ dong, tong }: { dong: DanhSachPhat["dong"]; tong: number }) {
  return (
    <table>
      <thead>
        <tr>
          <th style={{ width: "6%" }}>STT</th>
          <th style={{ width: "11%" }}>Buồng giam</th>
          <th style={{ width: "20%" }}>Họ và tên</th>
          <th>Mặt hàng</th>
          <th style={{ width: "9%" }}>ĐVT</th>
          <th style={{ width: "9%" }}>Số lượng</th>
          <th style={{ width: "11%" }}>Ký nhận</th>
        </tr>
      </thead>
      <tbody>
        {dong.map((d, i) => (
          <tr key={`${d.khoa}-${d.mon.productId}`}>
            <td style={oDem}>{i + 1}</td>
            <td style={oDem}>{d.buongGiam || "—"}</td>
            <td>{d.hoTen}</td>
            <td>{d.mon.ten}</td>
            <td style={oDem}>{d.mon.donViTinh}</td>
            <td style={oSo}>{so(d.mon.soLuong)}</td>
            <td />
          </tr>
        ))}
        <tr>
          <td colSpan={5} style={{ ...oSo, fontWeight: 700 }}>
            TỔNG CỘNG
          </td>
          <td style={{ ...oSo, fontWeight: 700 }}>{so(tong)}</td>
          <td />
        </tr>
      </tbody>
    </table>
  );
}

function BangTheoMon({ mon, tong }: { mon: DanhSachPhat["mon"]; tong: number }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Mặt hàng</th>
          <th style={{ width: "9%" }}>ĐVT</th>
          <th style={{ width: "11%" }}>Buồng giam</th>
          <th style={{ width: "24%" }}>Họ và tên</th>
          <th style={{ width: "9%" }}>Số lượng</th>
          <th style={{ width: "11%" }}>Ký nhận</th>
        </tr>
      </thead>
      <tbody>
        {mon.map((m) => (
          <MonNhom key={m.productId} matHang={m} />
        ))}
        <tr>
          <td colSpan={4} style={{ ...oSo, fontWeight: 700 }}>
            TỔNG CỘNG
          </td>
          <td style={{ ...oSo, fontWeight: 700 }}>{so(tong)}</td>
          <td />
        </tr>
      </tbody>
    </table>
  );
}

function MonNhom({ matHang }: { matHang: DanhSachPhat["mon"][number] }) {
  return (
    <>
      {matHang.nguoi.map((p, i) => (
        <tr key={`${matHang.productId}-${p.khoa}`}>
          <td>{i === 0 ? matHang.ten : ""}</td>
          <td style={oDem}>{i === 0 ? matHang.donViTinh : ""}</td>
          <td style={oDem}>{p.buongGiam || "—"}</td>
          <td>{p.hoTen}</td>
          <td style={oSo}>{so(p.soLuong)}</td>
          <td />
        </tr>
      ))}
      <tr>
        <td colSpan={4} style={{ ...oSo, fontWeight: 700 }}>
          Cộng {matHang.ten}
        </td>
        <td style={{ ...oSo, fontWeight: 700 }}>{so(matHang.soLuong)}</td>
        <td />
      </tr>
    </>
  );
}

/* ------------------------------ Chữ ký ------------------------------ */

function KhoiChuKy() {
  const d = new Date();
  const o = (them: CSSProperties = {}): CSSProperties => ({
    border: "none",
    textAlign: "center",
    padding: 2,
    ...them,
  });

  return (
    <div style={{ pageBreakInside: "avoid" }}>
      <div style={{ textAlign: "right", marginTop: 16, fontStyle: "italic" }}>
        Ngày {d.getDate()} tháng {d.getMonth() + 1} năm {d.getFullYear()}
      </div>
      <table style={{ width: "100%", marginTop: 4, borderCollapse: "collapse" }}>
        <tbody>
          <tr>
            {["Người lập danh sách", "Người phát hàng", "Người nhận hàng"].map((nhan) => (
              <td key={nhan} style={o({ fontWeight: 700, width: `${100 / 3}%` })}>
                {nhan}
              </td>
            ))}
          </tr>
          <tr>
            {["Người lập danh sách", "Người phát hàng", "Người nhận hàng"].map((nhan) => (
              <td key={nhan} style={o({ fontStyle: "italic", fontSize: "11pt" })}>
                (Ký, ghi rõ họ tên)
              </td>
            ))}
          </tr>
          <tr>
            {["Người lập danh sách", "Người phát hàng", "Người nhận hàng"].map((nhan) => (
              <td key={nhan} style={o({ height: 75 })} />
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
