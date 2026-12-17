import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, IBM_Plex_Mono, Literata } from "next/font/google";
import "./globals.css";

const TEN_UNG_DUNG = "Quản lý căn tin phạm nhân";

// Ba vai trò chữ, đều có bộ dấu tiếng Việt: nội dung, tiêu đề, số liệu.
const chuNoiDung = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-viet-nam",
  display: "swap",
});

// Literata là font biến thiên: không khai báo `weight` để chỉ tải một tệp cho
// mọi độ đậm thay vì tải riêng từng nét (500/600/700 × hai bộ dấu).
const chuTieuDe = Literata({
  subsets: ["latin", "vietnamese"],
  variable: "--font-literata",
  display: "swap",
});

// Chữ số liệu không nằm trên đường hiện chữ đầu tiên: tắt preload để tránh
// giành băng thông với font nội dung, trình duyệt vẫn tải khi gặp chữ cần dùng.
const chuSoLieu = IBM_Plex_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: TEN_UNG_DUNG,
  description: "Lập phiếu bán hàng cho can phạm tại căn tin",
  applicationName: TEN_UNG_DUNG,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Căn tin",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: TEN_UNG_DUNG,
    title: TEN_UNG_DUNG,
    description: "Lập phiếu bán hàng cho can phạm tại căn tin",
  },
};

export const viewport: Viewport = {
  themeColor: "#16201c",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: các tiện ích trình duyệt (ColorZilla, Grammarly…)
    // tự chèn thuộc tính vào <html>/<body> trước khi React hydrate, làm React báo
    // lỗi hydration giả. Thuộc tính này chỉ bỏ qua khác biệt ở đúng hai thẻ đó,
    // không che lỗi hydration thật ở các component bên trong.
    <html
      lang="vi"
      className={`h-full ${chuNoiDung.variable} ${chuTieuDe.variable} ${chuSoLieu.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
