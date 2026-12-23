import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  transpilePackages: [
    '@buildmate/ui',
    '@buildmate/shared-constants',
    '@buildmate/shared-types',
    '@buildmate/validation',
  ],
};

export default nextConfig;
