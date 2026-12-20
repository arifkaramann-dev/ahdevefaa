import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  poweredByHeader: false,
  // Lesson texts are read at runtime; ship them with the standalone server.
  outputFileTracingIncludes: { '/api/mektep': ['./content/mektep/**/*'] },
  // The reading circle used to live at /mektep; keep old links and notifications working.
  async redirects() {
    return [{ source: '/mektep', destination: '/meclis', permanent: true }];
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), geolocation=()' }
    ] }, { source: '/api/:path*', headers: [
      { key: 'Cache-Control', value: 'private, no-store, max-age=0' }
    ] }];
  }
};
export default config;
