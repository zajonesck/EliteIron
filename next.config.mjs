/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the site on one address so Google doesn't see two copies
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.eliteironsp.com' }],
        destination: 'https://eliteironsp.com/:path*',
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.squarespace-cdn.com',
      },
      {
        protocol: 'https',
        hostname: 'files.cdn.printful.com',
      },
      {
        protocol: 'https',
        hostname: '*.cdn.printful.com',
      },
    ],
  },
};

export default nextConfig;
