import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // Hides the floating Next.js "N" badge in development so screenshots stay clean; errors still show.
  devIndicators: false,
};

export default nextConfig;
