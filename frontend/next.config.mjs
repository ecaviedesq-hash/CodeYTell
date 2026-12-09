import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(fileURLToPath(import.meta.url));
const staticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
const basePath = staticExport ? process.env.NEXT_PUBLIC_BASE_PATH || "/CodeYTell" : "";
const backendUrl = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,
  ...(staticExport
    ? {
        output: "export",
        basePath,
        assetPrefix: basePath,
        images: { unoptimized: true },
        trailingSlash: true,
      }
    : {
        async rewrites() {
          return [{ source: "/backend/:path*", destination: `${backendUrl}/:path*` }];
        },
      }),
};

export default nextConfig;
