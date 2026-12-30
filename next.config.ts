import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : undefined;

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  // La foto de la receta va en el formulario de compra. Vercel corta en 4,5 MB; el formulario limita a 4.
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  images: {
    // E2E_UNOPTIMIZED_IMAGES=1 solo se usa en pruebas con un Supabase simulado local.
    unoptimized: process.env.E2E_UNOPTIMIZED_IMAGES === "1",
    remotePatterns: supabaseUrl
      ? [
          {
            protocol: supabaseUrl.protocol === "http:" ? "http" : "https",
            hostname: supabaseUrl.hostname,
            port: supabaseUrl.port,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
