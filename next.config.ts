import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully static export: the site is data-driven and can be hosted on Vercel
  // (or any static host / CDN) with zero server runtime.
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
  // Tailwind CSS v4 is compiled through the Turbopack loader installed by
  // create-next-app (see package.json: @tailwindcss/turbopack).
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
