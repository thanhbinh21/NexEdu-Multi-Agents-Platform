import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  devIndicators: false,
  async redirects() {
    return [
      { source: '/dashboard/paths', destination: '/learning-packs', permanent: false },
      { source: '/dashboard/roadmaps', destination: '/roadmaps', permanent: false },
      { source: '/dashboard/my-roadmaps', destination: '/my-roadmaps', permanent: false },
      { source: '/help', destination: '/support', permanent: false },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '8mb' },
  },
  turbopack: {
    root: path.join(__dirname, "../.."),
  },
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
      {
        protocol: "https",
        hostname: "i.pravatar.cc",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
      },
    ],
  },
};

export default nextConfig;
