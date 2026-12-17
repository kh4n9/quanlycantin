import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quản lý căn tin phạm nhân",
    short_name: "Căn tin",
    description: "Lập phiếu bán hàng cho can phạm tại căn tin",
    start_url: "/",
    display: "standalone",
    background_color: "#eef0e9",
    theme_color: "#131e19",
    lang: "vi",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
