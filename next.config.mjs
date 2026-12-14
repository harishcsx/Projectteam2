/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }] },
  experimental: { serverComponentsExternalPackages: ["@prisma/client", "bcryptjs"] },
};
export default nextConfig;
