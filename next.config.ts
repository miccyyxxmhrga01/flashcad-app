import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const isCapacitor = process.env.CAPACITOR_BUILD === "true";
const rootDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  outputFileTracingRoot: rootDir,
  ...(isCapacitor
    ? {
        output: "export",
        trailingSlash: true,
      }
    : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
