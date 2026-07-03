/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // better-sqlite3 เป็น native module — กันไม่ให้ Next bundle ฝั่ง server (Next 14)
  experimental: { serverComponentsExternalPackages: ['better-sqlite3'] },
};
export default nextConfig;
