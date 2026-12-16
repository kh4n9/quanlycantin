import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { COOKIE_PHIEN } from "@/lib/phien";

export default async function Page() {
  // Chưa có cookie phiên thì biết chắc là chưa đăng nhập: dựng thẳng màn hình
  // đăng nhập ngay trong lượt tải đầu, khỏi chờ gọi máy chủ hay kết nối Mongo.
  const kho = await cookies();
  return <AppShell coPhien={kho.has(COOKIE_PHIEN)} />;
}
