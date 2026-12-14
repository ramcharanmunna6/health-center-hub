/** @type {import('next').NextConfig} */
const { resolveBackendInternalUrl } = require('./backend-proxy.config');

const nextConfig = {
  async rewrites() {
    const backendInternalUrl = resolveBackendInternalUrl(process.env);
    return [
      {
        source: '/api/:path*',
        destination: `${backendInternalUrl}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
