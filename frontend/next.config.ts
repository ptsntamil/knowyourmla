import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  redirects: async () => [
    {
      source: "/",
      destination: "/tn",
      permanent: true,
    },
    {
      source: "/district/:slug",
      destination: "/tn/districts/:slug",
      permanent: true,
    },
    {
      source: "/constituency/:slug",
      destination: "/tn/constituency/:slug",
      permanent: true,
    },
    {
      source: "/mla/list",
      destination: "/tn/mla/list",
      permanent: true,
    },
    {
      source: "/mla/:slug",
      destination: "/tn/mla/:slug",
      permanent: true,
    },
    {
      source: "/tn/elections/:year/pre-election-insights",
      destination: "/tn/elections/:year",
      permanent: true,
    },
    {
      source: "/tn/constituency/:slug/election/:year/polling-stations",
      destination: "/tn/booths/:slug",
      permanent: true,
    },
  ],
  turbopack: {},
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
      };
    }
    return config;
  },
};

export default nextConfig;
