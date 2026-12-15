import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const gribouille = localFont({ src: "./fonts/Gribouille-Regular.ttf", variable: "--font-gribouille" });

export const metadata: Metadata = {
  title: "EscapeG",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={gribouille.variable}>
      <body>{children}</body>
    </html>
  );
}
