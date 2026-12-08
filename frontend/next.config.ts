import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// In development, let other devices on the same Wi-Fi open the app at this machine's LAN address.
const lanHosts = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === "IPv4" && !n.internal)
  .map((n) => n!.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: lanHosts,
  // The system walkthrough is a static page in public/; serve it at a clean URL.
  async rewrites() {
    return [{ source: "/walkthrough", destination: "/walkthrough.html" }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource: { request: string }) => {
          resource.request = resource.request.replace(/^node:/, "");
        })
      );
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        "fs/promises": false,
        https: false,
        http: false,
        path: false,
        os: false,
        express: false,
      };
    }
    return config;
  },
};

export default nextConfig;
