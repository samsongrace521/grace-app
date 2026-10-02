import "./globals.css";
import "leaflet/dist/leaflet.css";
import Link from "next/link";

export const metadata = { title: "親子尋寶活動單", description: "記錄出遊、生成各年齡層的尋寶活動單" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        <header className="top">
          <Link href="/">🧭 親子尋寶</Link>
          <Link href="/places/new">＋ 新增地點</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
