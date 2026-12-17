import type { Metadata, Viewport } from "next";
import { body, display } from "./fonts";
import "./globals.css";

/**
 * OGP 画像は絶対URLが必要。NEXT_PUBLIC_SITE_URL がなければ、GitHub Actions が自動で設定する
 * GITHUB_REPOSITORY（owner/repo）から GitHub Pages のURLを組み立てる。
 */
function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return "";
  const [owner, name] = repo.split("/");
  const host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}` : `https://${host}/${name}`;
}

const SITE_URL = siteUrl();
const ogImage = SITE_URL ? `${SITE_URL}/og.png` : "/og.png";

const title = "言い訳ガチャ｜できない理由、3秒で製造。";
const description =
  "ハンドルを回すと、上司・恋人・先生への「できない言い訳」がガチャで出てくる。N〜URのレア度、成功率、予想ツッコミまで判定。#今日の言い訳 で晒そう。";

export const metadata: Metadata = {
  title,
  description,
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  openGraph: {
    title,
    description,
    type: "website",
    locale: "ja_JP",
    siteName: "言い訳ガチャ",
    images: [{ url: ogImage, width: 1200, height: 630, alt: "言い訳ガチャ" }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [ogImage],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0620",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
