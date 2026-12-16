import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const gribouille = localFont({ src: "./fonts/Gribouille-Regular.ttf", variable: "--font-gribouille" });
const fredoka = localFont({ src: "./fonts/Fredoka-Bold.woff2", weight: "700", variable: "--font-fredoka" });
const bangers = localFont({ src: "./fonts/Bangers-Regular.ttf", variable: "--font-fight" });
const pen = localFont({ src: "./fonts/Caveat.ttf", weight: "400 700", variable: "--font-pen" });

export const metadata: Metadata = {
  title: "EscapeG",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${gribouille.variable} ${fredoka.variable} ${bangers.variable} ${pen.variable}`}>
      <body>{children}</body>
    </html>
  );
}
