import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Résolus par Wrangler avec la condition « workerd » (moteur WASM de Prisma, sockets de pg).
  serverExternalPackages: ["@prisma/client", ".prisma/client", "pg"],
  images: {
    // Un seul format : limite les transformations facturées par Cloudflare Images.
    formats: ["image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  poweredByHeader: false,
  compress: true,
  async redirects() {
    // Le portfolio a été retiré : les anciens liens partagés mènent à l’accueil.
    return ["/portfolio", "/portfolio/:path*"].map((source) => ({ source, destination: "/", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "CDN-Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns"],
    serverActions: {
      bodySizeLimit: "80mb",
    },
  },
};

export default nextConfig;
