import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Chỉ kéo về đúng các thành phần cần dùng từ hai gói có nhiều nhánh xuất.
    optimizePackageImports: ["@base-ui/react", "lucide-react"],
  },
  // Huy hiệu dev mặc định nằm ở góc dưới trái, đè lên nút "Đổi mật khẩu" và
  // "Đăng xuất" ở chân thanh điều hướng. Chuyển lên góc trên phải cho khỏi vướng.
  devIndicators: {
    position: "top-right",
  },
};

export default nextConfig;
