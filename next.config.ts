import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Soft navigasyonlarda RSC payload’unu kısa süre yeniden kullan (Next 15 varsayılanı 0)
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    optimizePackageImports: ["lucide-react", "date-fns", "date-fns-tz"],
  },
};

export default nextConfig;
