import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  logging: {
    serverFunctions: false, // Server action arguments can include passwords and private learner data.
    incomingRequests: {
      ignore: [/\/(?:reset-password|verify-email|auth\/google\/callback)(?:[/?]|$)/],
    },
  },
  async headers() {
    const proofHeaders = [
      { key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ];
    return ['/reset-password', '/verify-email', '/auth/google/callback'].map((source) => ({
      source,
      headers: proofHeaders,
    }));
  },
  async redirects() {
    return [
      { source: '/admin/creator-learning-paths', destination: '/admin/courses?tab=creatorPaths', permanent: false },
      { source: '/dashboard/roadmaps', destination: '/roadmaps', permanent: false },
      { source: '/dashboard/my-roadmaps', destination: '/my-roadmaps', permanent: false },
      { source: '/help', destination: '/support', permanent: false },
      { source: '/studio', destination: '/creator/studio', permanent: true },
      { source: '/instructor', destination: '/creator/studio', permanent: true },
      { source: '/instructor/:path*', destination: '/creator/studio/:path*', permanent: true },
      { source: '/instructors', destination: '/creators', permanent: true },
      { source: '/instructors/:path*', destination: '/creators/:path*', permanent: true },
      { source: '/admin/instructor-requests', destination: '/admin/creator-applications', permanent: true },
      { source: '/admin/instructor-requests/:path*', destination: '/admin/creator-applications/:path*', permanent: true },
      { source: '/creator/status', destination: '/contribute/status', permanent: true },
      { source: '/become-instructor', destination: '/contribute', permanent: true },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '8mb' },
    optimizePackageImports: ['lucide-react', 'date-fns'],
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
      ...(() => {
        const raw = process.env.NEXT_PUBLIC_GATEWAY_URL?.trim();
        if (!raw) return [];
        try {
          const parsed = new URL(raw);
          if ((parsed.protocol === "http:" || parsed.protocol === "https:") && !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
            return [{ protocol: parsed.protocol.slice(0, -1) as "http" | "https", hostname: parsed.hostname }];
          }
        } catch {
          // Ignore malformed build-time URL; validator handles runtime config.
        }
        return [];
      })(),
    ],
  },
};

export default nextConfig;
