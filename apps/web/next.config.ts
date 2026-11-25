import type { NextConfig } from 'next';

const liveE2eDistDir = process.env.LIVE_E2E_NEXT_DIST_DIR;
if (liveE2eDistDir && !/^\.next-live-e2e-[0-9a-f-]+$/i.test(liveE2eDistDir)) {
  throw new Error('LIVE_E2E_NEXT_DIST_DIR must use the guarded live E2E directory name.');
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  ...(liveE2eDistDir ? { distDir: liveE2eDistDir } : {}),
};

export default nextConfig;
