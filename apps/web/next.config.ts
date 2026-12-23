import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    '@buildmate/ui',
    '@buildmate/shared-constants',
    '@buildmate/shared-types',
    '@buildmate/validation',
  ],
};

export default nextConfig;
