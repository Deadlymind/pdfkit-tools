import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  experimental: { cpus: 2 },
  // Every page is a folder with an index file, so its address works with and without the slash at the end.
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
