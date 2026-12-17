import type { NextConfig } from "next";

// GitHub Pages (プロジェクトページ) は https://<user>.github.io/<repo>/ 配下で配信されるため、
// ビルド時に NEXT_PUBLIC_BASE_PATH="/<repo>" を渡す（ワークフローで自動設定）。
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
