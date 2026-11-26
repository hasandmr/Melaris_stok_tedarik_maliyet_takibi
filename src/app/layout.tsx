import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Melaris Halı — Stok Yönetimi",
  description:
    "Melaris Halı tedarik, depo, stok ve maliyet yönetim sistemi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Toaster/middleware yok — yayın E80 teşhisi için kök mümkün olduğunca sade
  return (
    <html lang="tr">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
