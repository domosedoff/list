import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  async redirects() {
    return [{ source: "/terrasa.html", destination: "/terrasa", permanent: true }];
  },
};

export default nextConfig;
