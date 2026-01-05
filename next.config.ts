import type { NextConfig } from 'next';

/** @type {import('next').NextConfig} */
const nextConfig: NextConfig = {
    images: {
      remotePatterns: [
        {
          protocol: 'http',
          hostname: 'localhost',
          pathname: '/ipfs/**',
        },
        {
          protocol: 'https',
          hostname: 'ipfs.io',
          pathname: '/ipfs/**',
        },
        {
          protocol: 'https',
          hostname: 'permagate.io',
          pathname: '/**',
        },
      ],
    },
    experimental: {
      serverActions: {
        bodySizeLimit: '135mb',
      },
    },
    webpack: (config, { isServer }) => {
      if (!isServer) {
        // Polyfill Node.js modules for browser
        config.resolve.fallback = {
          ...config.resolve.fallback,
          dgram: false,
          net: false,
          tls: false,
          fs: false,
          dns: false,
        };
      }
      return config;
    },
  };

  module.exports = nextConfig;