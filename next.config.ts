import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allows CI verification to build alongside a local dev server without both
  // processes writing to the same .next directory.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /* config options here */
  typescript: {
    // Allow deployment on Vercel even with TypeScript errors
    ignoreBuildErrors: true
  },
   eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    domains: ["res.cloudinary.com"],
    
  },
};

export default nextConfig;
