import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DZ AI AUTO TẠO SEEDING — Design by Thắng Đại Đế",
  description:
    "Công cụ lên ý tưởng seeding bằng OpenAI, biên tập hội thoại khách hàng - shop và xuất bộ ảnh feedback PNG chuẩn kích thước.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased">{children}</body>
    </html>
  );
}
