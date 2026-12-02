/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // exceljs se usa solo en el servidor (descarga a Excel); no se empaqueta con el resto
  experimental: { serverComponentsExternalPackages: ['exceljs'] },
}
module.exports = nextConfig
