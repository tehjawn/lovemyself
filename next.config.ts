import type { NextConfig } from "next";

const isWebRuntime =
  process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_MIRROR_RUNTIME: isWebRuntime ? "web" : "local",
  },
  serverExternalPackages: ["better-sqlite3", "kokoro-js", "onnxruntime-node"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
