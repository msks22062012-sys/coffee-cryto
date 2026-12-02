import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/cormorant/index.css";
import "@fontsource-variable/cormorant/wght-italic.css";
import "@fontsource-variable/onest/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Зерно — кофейня и обжарка на Покровке",
  description:
    "Кофе собственной обжарки, десерты своей выпечки и меню в 3D. Соберите заказ, оплатите онлайн и заберите на стойке без очереди.",
};

export const viewport: Viewport = {
  themeColor: "#120a06",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-dvh overflow-x-hidden antialiased">{children}</body>
    </html>
  );
}
